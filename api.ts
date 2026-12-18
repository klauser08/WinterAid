import { createHash, randomUUID } from "node:crypto";
import {
  check,
  applyCommand,
  parse,
  people,
  sites,
  skus,
  stock,
  demand,
  matches,
  distance,
  volunteers,
  type State,
} from "./core.ts";
export type Change = ReturnType<typeof applyCommand>;
export interface Store {
  read(pk: string, sk: string): Promise<string | undefined>;
  events(
    pk: string,
    cursor: string,
    limit: number,
  ): Promise<{ data: Change["event"][]; cursor: string }>;
  commit(pk: string, key: string, receipt: string, x: Change): Promise<void>;
}
export function project(s: State, user: string) {
  const lead = user === "lead",
    vol = volunteers.includes(user),
    needs = s.needs.map((n) => demand(s, n));
  const dest = (id: string) => needs.find((n) => n.id === id)!.site;
  return {
    user,
    alias: people[user],
    sites,
    hubs: s.hubs,
    shelters: s.shelters,
    version: s.version,
    stock: lead ? s.hubs.map((hub) => ({ hub, ...stock(s, hub) })) : [],
    total: lead ? stock(s) : undefined,
    donations: s.donations.filter((d) => lead || d.owner === user),
    needs: needs.filter((n) => lead || n.site === user),
    matches: lead ? matches(s) : [],
    offers: s.offers
      .filter((o) => (vol || lead) && o.status === "Open")
      .map((o) => ({
        ...o,
        site: dest(o.need),
        km: distance(o.hub, dest(o.need)),
      })),
    runs: s.runs
      .filter((r) => lead || r.owner === user)
      .map((r) => ({
        ...r,
        alias: people[r.owner],
        site: dest(r.need),
        plan: r.plan
          ? {
              ...r.plan,
              site: dest(r.plan.need),
              gap: needs.find((n) => n.id === r.plan!.need)!.gap,
            }
          : null,
        stops: r.stops.map((t) => ({ ...t, site: dest(t.need) })),
      })),
    incoming: s.runs.flatMap((r) =>
      r.stops
        .filter((t) => dest(t.need) === user && t.status !== "Received")
        .map((t) => ({ ...t, run: r.id, rev: r.rev, hub: r.hub })),
    ),
  };
}
export type View = ReturnType<typeof project>;
export const prefix = "/api/v1/";
export async function api(
  db: Store,
  network: string,
  user: string,
  method: string,
  url: URL,
  body: string,
  key = "",
) {
  check(Object.hasOwn(people, user), 401, "Sign in required");
  const match = /^\/api\/v1\/items\/(blankets|jackets)\/([a-z]+)$/.exec(
    url.pathname,
  );
  check(match && skus.includes(match[1]), 404, "Unknown path");
  const [, sku, a] = match,
    pk = "NETWORK#" + network + "#ITEM#" + sku;
  const read = async () => {
    const raw = await db.read(pk, "STATE");
    check(raw, 503, "Network unavailable");
    return JSON.parse(raw) as State;
  };
  const p = url.searchParams;
  if (method === "GET" && a === "events") {
    check(user === "lead", 403);
    const cursor = p.get("cursor") || "",
      limit = Number(p.get("limit") || 30),
      filter = p.get("id") || "";
    check(
      new Set(p.keys()).size === p.size &&
        [...p.keys()].every((k) => ["cursor", "limit", "id"].includes(k)) &&
        /^([\w.:#-]{0,100})$/.test(cursor) &&
        (!cursor || cursor.startsWith("EVENT#")) &&
        /^[\w-]{0,50}$/.test(filter) &&
        Number.isInteger(limit) &&
        limit >= 1 &&
        limit <= 100,
      400,
    );
    const page = await db.events(pk, cursor, limit);
    if (filter)
      page.data = page.data.filter((e) =>
        [e.gift, e.need, e.run, e.record, ...e.changed].includes(filter),
      );
    return page;
  }
  check(!p.size, 400);
  if (method === "GET" && a === "state") return project(await read(), user);
  check(method === "POST", 404);
  check(
    /^[a-zA-Z0-9_-]{8,100}$/.test(key) && Buffer.byteLength(body) <= 4096,
    400,
    "Require intent key and ≤4 KiB JSON",
  );
  let input;
  try {
    input = JSON.parse(body);
  } catch {
    check(false, 400, "Invalid JSON");
  }
  const c = parse(a, input),
    hash = createHash("sha256")
      .update(method + url.pathname + JSON.stringify(c))
      .digest("hex"),
    sk = "IDEM#" + user + "#" + key;
  const replay = async () => {
    const raw = await db.read(pk, sk);
    if (!raw) return;
    const old = JSON.parse(raw);
    check(old.hash === hash, 409, "Intent key already used");
    return old.result;
  };
  const deadline = Date.now() + 5000;
  for (let i = 0; i < 6 && Date.now() < deadline; i++) {
    const prior = await replay();
    if (prior) return prior;
    const s = await read();
    let x: Change;
    try {
      x = applyCommand(s, user, c, new Date().toISOString(), randomUUID(), sku);
    } catch (e) {
      const done = await replay();
      if (done) return done;
      throw e;
    }
    try {
      await db.commit(pk, sk, JSON.stringify({ hash, result: x.result }), x);
      return x.result;
    } catch (e) {
      const done = await replay();
      if (done) return done;
      if (
        ![
          "Conflict",
          "TransactionCanceledException",
          "TransactionConflictException",
          "TimeoutError",
          "InternalServerError",
          "ProvisionedThroughputExceededException",
          "ThrottlingException",
          "ECONNRESET",
        ].includes((e as Error).name)
      )
        throw e;
      await new Promise((resolve) =>
        setTimeout(resolve, Math.random() * 15 * 2 ** i),
      );
    }
  }
  check(false, 503, "Busy. Retry the same action.");
}
export function failure(e: unknown) {
  const err = e as { status?: number; message?: string };
  return {
    status: err.status || 503,
    error:
      err.status && err.status < 500
        ? err.message
        : "Service unavailable. Retry with the same inputs.",
  };
}
export function eventKey(x: Change) {
  return (
    "EVENT#" +
    String(x.state.version).padStart(12, "0") +
    "#" +
    x.event.correlation
  );
}
