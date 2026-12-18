import { z } from "zod";
export const people: Record<string, string> = {
  lead: "Meera · Coordinator",
  donor: "Dev · Donor",
  asha: "Asha · Volunteer",
  kabir: "Kabir · Volunteer",
  river: "River manager",
  park: "Park manager",
  hill: "Hill manager",
};
export const sites: Record<string, [string, number, number]> = {
  north: ["North Hub", 25.34, 82.98],
  east: ["East Hub", 25.3, 83.04],
  river: ["River Shelter", 25.32, 83],
  park: ["Park Shelter", 25.29, 82.99],
  hill: ["Hill Shelter", 25.37, 83.02],
};
export const skus = ["blankets", "jackets"];
export const volunteers = ["asha", "kabir"];
export function check(
  ok: unknown,
  status = 409,
  message = "Instructions changed. Review current quantities and retry.",
): asserts ok {
  if (!ok) throw Object.assign(Error(message), { status });
}
type Row = { id: string; rev: number };
type Need = Row & {
  site: string;
  target: number;
  urgency: string;
  note: string;
  created: string;
  updated: string;
};
type Offer = Row & { hub: string; need: string; qty: number; status: string };
type Stop = Row & { need: string; qty: number; status: string; order: number };
type Plan = { need: string; qty: number; reason: string };
type Run = Offer & {
  owner: string;
  offer: string;
  reserved: number;
  picked: number;
  loose: number;
  returned: number;
  stops: Stop[];
  plan?: Plan;
  change: string;
};
export type State = {
  version: number;
  hubs: string[];
  shelters: string[];
  donations: (Row & {
    hub: string;
    qty: number;
    status: string;
    owner: string;
  })[];
  needs: Need[];
  offers: Offer[];
  runs: Run[];
};
export function seed(rich: boolean, sku: string, time: string): State {
  const b = sku === "blankets",
    active = b || rich;
  const s: State = {
    version: 0,
    hubs: rich ? ["north", "east"] : ["north"],
    shelters: rich ? ["river", "park", "hill"] : ["river", "park"],
    donations: active
      ? [
          {
            id: "gift",
            rev: 1,
            qty: b ? 100 : 25,
            owner: "donor",
            hub: b ? "north" : "east",
            status: rich ? "Received" : "Pledged",
          },
        ]
      : [],
    needs: [],
    offers: [],
    runs: [],
  };
  if (active)
    s.needs = s.shelters.map((site, i) => ({
      id: site,
      site,
      target: [70, 40, 35][i],
      urgency: ["critical", "high", "normal"][i],
      note: "",
      rev: 1,
      created: time,
      updated: time,
    }));
  if (rich && b) {
    let x = s;
    for (const [action, actor, body] of [
      ["publish", "lead", { hub: "north", need: "river", qty: 70, rev: 1 }],
      ["claim", "asha", { id: "publish", rev: 1 }],
      ["pickup", "asha", { id: "claim", rev: 1 }],
      [
        "edit",
        "river",
        { id: "river", target: 40, reason: "Lower headcount", rev: 1 },
      ],
    ] as const)
      x = applyCommand(x, actor, parse(action, body), time, action, sku).state;
    return x;
  }
  return s;
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
export function stock(s: State, hub?: string) {
  const runs = s.runs.filter((r) => !hub || r.hub === hub);
  const received = sum(
    s.donations
      .filter((d) => (!hub || hub === d.hub) && d.status === "Received")
      .map((d) => d.qty),
  );
  const reserved = sum(runs.map((r) => r.reserved)),
    delivered = sum(
      runs.flatMap((r) =>
        r.stops.filter((t) => t.status === "Received").map((t) => t.qty),
      ),
    ),
    transit = sum(runs.map((r) => r.picked - r.returned)) - delivered;
  return {
    received,
    available: received - reserved - transit - delivered,
    reserved,
    transit,
    delivered,
  };
}
export function demand(s: State, n: Need) {
  const stops = s.runs.flatMap((r) => r.stops).filter((t) => t.need === n.id);
  const delivered = sum(
      stops.filter((t) => t.status === "Received").map((t) => t.qty),
    ),
    transit = sum(stops.map((t) => t.qty)) - delivered,
    reserved = sum(
      s.runs.filter((r) => r.need === n.id).map((r) => r.reserved),
    );
  return {
    ...n,
    delivered,
    transit,
    reserved,
    outstanding: n.target - delivered,
    gap: n.target - delivered - reserved - transit,
  };
}
export function distance(a: string, b: string) {
  const [, x, y] = sites[a],
    [, u, v] = sites[b],
    k = Math.PI / 180;
  return (
    12742 *
    Math.asin(
      Math.sqrt(
        Math.sin(((x - u) * k) / 2) ** 2 +
          Math.cos(x * k) * Math.cos(u * k) * Math.sin(((y - v) * k) / 2) ** 2,
      ),
    )
  );
}
export function matches(s: State) {
  return s.hubs
    .flatMap((hub) =>
      s.needs.map((n) => {
        const { gap } = demand(s, n),
          available = stock(s, hub).available,
          km = distance(hub, n.site),
          urgency =
            n.urgency === "critical" ? 100 : n.urgency === "high" ? 70 : 30,
          shortage = n.target ? (100 * gap) / n.target : 0,
          proximity = 100 * Math.max(0, 1 - km / 30);
        return {
          hub,
          need: n.id,
          site: n.site,
          rev: n.rev,
          created: n.created,
          available,
          gap,
          km,
          qty: Math.min(gap, available),
          urgency,
          shortage,
          proximity,
          score: (0.35 * urgency + 0.25 * shortage + 0.1 * proximity) / 0.7,
        };
      }),
    )
    .filter((m) => m.qty > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.created.localeCompare(b.created) ||
        a.km - b.km ||
        a.need.localeCompare(b.need) ||
        a.hub.localeCompare(b.hub),
    );
}
const id = z.string().regex(/^[a-zA-Z0-9-]{1,50}$/),
  qty = z.int().min(1).max(10000),
  rev = z.int().positive(),
  reason = z.string().trim().min(1).max(240),
  urgency = z.enum(["normal", "high", "critical"]),
  base = { id, rev },
  stop = { ...base, stop: id, qty };
const shapes = {
  pledge: { hub: id, qty },
  receive: base,
  withdraw: base,
  request: { site: id, target: qty, urgency, note: reason.optional() },
  edit: {
    ...base,
    target: z.int().min(0).max(10000),
    reason,
    urgency: urgency.optional(),
  },
  publish: { hub: id, need: id, qty, rev },
  revoke: base,
  claim: base,
  cancel: base,
  pickup: base,
  propose: { ...base, need: id, qty, reason },
  accept: base,
  decline: base,
  arrive: stop,
  confirm: stop,
  return: { ...base, qty, reason },
};
export function parse(action: string, body: unknown) {
  check(Object.hasOwn(shapes, action), 404);
  const result = z
    .strictObject(shapes[action as keyof typeof shapes])
    .safeParse(body);
  check(
    result.success,
    422,
    "Check fields, whole quantities (1–10000) and reason.",
  );
  return { action, ...result.data } as {
    action: keyof typeof shapes;
    id: string;
    rev: number;
    qty: number;
    hub: string;
    need: string;
    site: string;
    target: number;
    reason: string;
    note?: string;
    urgency: string;
    stop: string;
  };
}
function find<T extends Row>(rows: T[], id: string) {
  const x = rows.find((r) => r.id === id);
  check(x, 404, "Record missing");
  return x;
}
export function invariant(s: State) {
  for (const h of s.hubs)
    check(
      Object.values(stock(s, h)).every(
        (x) => Number.isSafeInteger(x) && x >= 0,
      ),
      500,
    );
  for (const n of s.needs) check(demand(s, n).gap >= 0, 500);
  for (const r of s.runs)
    check(
      r.loose >= 0 &&
        r.reserved >= 0 &&
        r.reserved + r.picked <= r.qty &&
        r.picked === r.returned + r.loose + sum(r.stops.map((t) => t.qty)) &&
        r.stops.every((t) => t.qty > 0),
      500,
    );
}
export function applyCommand(
  current: State,
  actor: string,
  c: ReturnType<typeof parse>,
  time: string,
  id: string,
  sku: string,
) {
  const s = structuredClone(current),
    a = c.action,
    lead = actor === "lead",
    allow = (x: boolean) => check(x, 403, "Outside your assignment"),
    fresh = (x: Row) => check(x.rev === c.rev),
    row = { id, rev: 1 };
  s.version++;
  let qty = c.qty,
    run = "",
    need = c.need || "",
    gift = "",
    detail = "",
    hub = c.hub || "";
  const changed: string[] = [];
  if (a === "claim" || a === "request" || a === "publish" || a === "pledge")
    check(
      s.donations.length + s.offers.length + s.needs.length + s.runs.length <
        300,
      409,
      "Network record limit reached",
    );
  if (hub) check(s.hubs.includes(hub), 422);
  if (a === "pledge") {
    allow(actor === "donor");
    gift = id;
    s.donations.push({ ...row, hub, qty, status: "Pledged", owner: actor });
  } else if (a === "receive" || a === "withdraw") {
    const d = find(s.donations, c.id);
    allow(a === "receive" ? lead : d.owner === actor);
    fresh(d);
    check(d.status === "Pledged");
    d.status = a === "receive" ? "Received" : "Withdrawn";
    d.rev++;
    gift = d.id;
    qty = d.qty;
    hub = d.hub;
  } else if (a === "request") {
    allow(actor === c.site && s.shelters.includes(actor));
    need = id;
    qty = c.target;
    s.needs.push({
      ...row,
      site: actor,
      target: qty,
      urgency: c.urgency,
      note: c.note || "",
      created: time,
      updated: time,
    });
  } else if (a === "edit") {
    const n = find(s.needs, c.id);
    allow(actor === n.site);
    fresh(n);
    need = n.id;
    const d = demand(s, n);
    check(
      c.target >= d.delivered,
      422,
      "Target cannot fall below confirmed deliveries.",
    );
    let excess = Math.max(0, n.target - d.gap - c.target);
    qty = Math.abs(n.target - c.target);
    detail = "Target " + n.target + " → " + c.target;
    n.target = c.target;
    n.updated = time;
    n.rev++;
    if (c.urgency) n.urgency = c.urgency;
    const touch = (r: Run, msg: string) => {
      r.rev++;
      r.change = msg + " · " + c.reason;
      changed.push(r.id);
      detail += " · " + msg;
      delete r.plan;
    };
    for (const r of [...s.runs].reverse()) {
      if (r.need === need && r.reserved && excess) {
        const q = Math.min(excess, r.reserved);
        excess -= q;
        touch(r, "Reservation " + r.reserved + " → " + (r.reserved - q));
        r.reserved -= q;
        if (!r.reserved) r.status = "Cancelled";
      }
    }
    for (const { r, t } of s.runs
      .flatMap((r) => r.stops.map((t) => ({ r, t })))
      .sort((x, y) => y.t.order - x.t.order)) {
      if (t.need === need && t.status !== "Received" && excess) {
        const q = Math.min(excess, t.qty);
        excess -= q;
        touch(
          r,
          sites[n.site][0] +
            " " +
            t.qty +
            " → " +
            (t.qty - q) +
            ", " +
            q +
            " held",
        );
        r.loose += q;
        t.qty -= q;
        t.rev++;
        t.status = "En route";
        r.stops = r.stops.filter((x) => x.qty);
      }
    }
  } else if (a === "publish") {
    allow(lead);
    fresh(find(s.needs, need));
    check(
      matches(s).some((m) => m.hub === hub && m.need === need && m.qty >= qty),
    );
    check(
      !s.offers.some(
        (o) => o.hub === hub && o.need === need && o.status === "Open",
      ),
      409,
      "Offer already open",
    );
    s.offers.push({ ...row, hub, need, qty, status: "Open" });
  } else if (a === "claim" || a === "revoke") {
    allow(a === "claim" ? volunteers.includes(actor) : lead);
    const o = find(s.offers, c.id);
    hub = o.hub;
    need = o.need;
    qty = o.qty;
    check(
      o.status === "Open",
      409,
      "Pickup " +
        o.status.toLowerCase() +
        ". " +
        stock(s, hub).available +
        " " +
        sku +
        " available at " +
        sites[hub][0] +
        ". Refresh offers.",
    );
    fresh(o);
    if (a === "claim")
      check(
        stock(s, hub).available >= qty &&
          demand(s, find(s.needs, need)).gap >= qty,
      );
    o.rev++;
    o.status = a === "claim" ? "Claimed" : "Cancelled";
    if (a === "claim") {
      run = id;
      s.runs.push({
        ...row,
        hub,
        need,
        qty,
        owner: actor,
        offer: o.id,
        reserved: qty,
        picked: 0,
        returned: 0,
        loose: 0,
        stops: [],
        status: "Reserved",
        change: "",
      });
    }
  } else {
    const r = find(s.runs, c.id);
    run = r.id;
    hub = r.hub;
    need = r.need;
    const add = (dest: string, q: number) =>
      r.stops.push({
        ...row,
        need: dest,
        qty: q,
        status: "En route",
        order: s.version,
      });
    if (a === "confirm") {
      allow(find(s.needs, find(r.stops, c.stop).need).site === actor);
    } else allow(a === "propose" || a === "return" ? lead : r.owner === actor);
    fresh(r);
    if (a === "pickup" || a === "cancel") {
      check(r.reserved > 0);
      qty = r.reserved;
      r.reserved = 0;
      r.status = "Cancelled";
      if (a === "pickup") {
        r.picked = qty;
        r.status = "In transit";
        add(need, qty);
      }
    } else if (a === "arrive" || a === "confirm") {
      const t = find(r.stops, c.stop);
      need = t.need;
      check(
        t.qty === qty && t.status === (a === "arrive" ? "En route" : "Arrived"),
      );
      t.status = a === "arrive" ? "Arrived" : "Received";
      t.rev++;
    } else if (a === "return") {
      check(qty <= r.loose);
      r.loose -= qty;
      r.returned += qty;
      delete r.plan;
    } else if (a === "propose") {
      check(
        r.stops.length < 12,
        409,
        "Stop limit reached. Confirm a physical return.",
      );
      need = c.need;
      check(
        !r.plan && qty <= r.loose && demand(s, find(s.needs, need)).gap >= qty,
      );
      r.plan = { need, qty, reason: c.reason };
    } else {
      check(r.plan);
      ({ need, qty } = r.plan);
      detail = r.plan.reason;
      if (a === "accept") {
        check(
          demand(s, find(s.needs, need)).gap >= qty,
          409,
          "Destination changed. Decline this plan for new instructions.",
        );
        r.loose -= qty;
        add(need, qty);
      }
      delete r.plan;
    }
    r.rev++;
    if (r.picked && !r.loose && r.stops.every((t) => t.status === "Received"))
      r.status = "Complete";
  }
  for (const r of s.runs)
    if (r.plan && demand(s, find(s.needs, r.plan.need)).gap < r.plan.qty) {
      r.change =
        "Proposal withdrawn · " +
        sites[find(s.needs, r.plan.need).site][0] +
        " no longer needs " +
        r.plan.qty +
        ". Goods remain in custody.";
      changed.push(r.id);
      r.rev++;
      delete r.plan;
    }
  for (const o of s.offers)
    if (
      o.status === "Open" &&
      (stock(s, o.hub).available < o.qty ||
        demand(s, find(s.needs, o.need)).gap < o.qty)
    ) {
      o.status = "Invalidated";
      o.rev++;
    }
  invariant(s);
  check(
    Buffer.byteLength(JSON.stringify(s)) <
      (["pledge", "request", "publish", "claim"].includes(a) ? 115000 : 250000),
    409,
    "Demo capacity reached.",
  );
  const snapshot = (x: State) => ({
    ...stock(x),
    gap: sum(x.needs.map((n) => demand(x, n).gap)),
    held: sum(x.runs.map((r) => r.loose)),
  });
  const result = {
    correlation: id,
    version: s.version,
    action: a,
    qty,
    run,
    need,
    gift,
    hub,
    record: c.id || id,
  };
  return {
    state: s,
    result,
    event: {
      ...result,
      actor: people[actor],
      time,
      reason: c.reason || a,
      detail,
      changed,
      before: snapshot(current),
      after: snapshot(s),
    },
  };
}
