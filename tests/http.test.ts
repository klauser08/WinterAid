import { test, expect, afterEach } from "vitest";
import { local } from "../server.ts";
import { audit } from "../audit.ts";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
let server: ReturnType<typeof local>;
async function close() {
  server.close();
  server.closeAllConnections();
  await once(server, "close");
}
afterEach(close);
async function setup(file = ":memory:", network = "story") {
  server = local(file);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base =
    "http://127.0.0.1:" +
    (server.address() as { port: number }).port +
    "/api/v1/";
  const tokens: Record<string, string> = {};
  for (const who of ["lead", "asha", "kabir", "river", "park", "donor"])
    tokens[who] = (
      await (
        await fetch(base + "session", {
          method: "POST",
          body: network + "/" + who,
        })
      ).json()
    ).token;
  async function call(
    who: string,
    a: string,
    b?: object,
    key: string = randomUUID(),
    status = 200,
  ) {
    const r = await fetch(base + "items/blankets/" + a, {
      method: b ? "POST" : "GET",
      headers: {
        authorization: "Bearer " + tokens[who],
        "idempotency-key": key,
      },
      body: JSON.stringify(b),
    });
    const data = await r.json();
    if (status) expect(r.status, JSON.stringify(data)).toBe(status);
    return { ...data, status: r.status };
  }
  const state = () => call("lead", "state"),
    receive = () => call("lead", "receive", { id: "gift", rev: 1 }),
    offer = async (qty = 70, need = "river", hub = "north", rev = 1) =>
      (await call("lead", "publish", { hub, qty, need, rev })).record;
  const start = async () => {
    await receive();
    return (await call("asha", "claim", { id: await offer(), rev: 1 })).run;
  };
  return { call, state, receive, offer, start };
}
const edit = { id: "river", target: 40, reason: "Count revised", rev: 1 };
test("race 20 claims and last 100 through both receipts", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "winter-race-")), "story.db");
  const { state, call, receive, offer } = await setup(file);
  expect((await state()).total.received).toBe(0);
  await receive();
  const before = await state();
  expect(before.matches[0].need).toBe("river");
  const id = await offer(),
    actors = ["asha", "kabir"];
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      call(actors[i % 2], "claim", { id, rev: 1 }, undefined, 0),
    ),
  );
  expect(results.filter((r) => r.status === 409)).toHaveLength(19);
  const win = results.findIndex((r) => r.status === 200),
    w = actors[win % 2],
    run = results[win].run;
  const after = await state();
  console.log(
    before.total,
    results[win],
    results.find((r) => r.status === 409),
    after.total,
  );
  expect(after.runs.length).toBe(1);
  expect(after.total.reserved).toBe(70);
  await call(w, "pickup", { id: run, rev: 1 });
  await call("river", "edit", edit);
  expect((await state()).runs[0].loose).toBe(30);
  await call("lead", "propose", {
    id: run,
    rev: 3,
    need: "park",
    qty: 30,
    reason: "Nearby gap",
  });
  await call(w, "accept", { id: run, rev: 4 });
  let rev = 5;
  for (const t of (await state()).runs[0].stops) {
    const b = { id: run, stop: t.id, qty: t.qty };
    await call(w, "arrive", { ...b, rev: rev++ });
    const replies = await Promise.all(
      [1, 2].map(() => call(t.site, "confirm", { ...b, rev }, undefined, 0)),
    );
    expect(replies.map((r) => r.status).sort()).toEqual([200, 409]);
    rev++;
  }
  const end = await state();
  expect(end.total).toEqual({
    received: 100,
    available: 30,
    reserved: 0,
    transit: 0,
    delivered: 70,
  });
  expect(end.matches[0].qty).toBe(10);
  const proof = audit(file);
  expect(
    proof.events.filter((e) => e.action === "claim").map((e) => e.correlation),
  ).toEqual([run]);
  expect(proof.totals).toEqual(end.total);
  console.log(
    "AWS SDK v3 local audit",
    proof.events.length,
    "events and receipts",
    proof.totals,
  );
  await call("river", "edit", { ...edit, rev: 2, target: 39 }, undefined, 422);
  expect(
    (await call("lead", "events")).data.map(
      (x: { action: string }) => x.action,
    ),
  ).toEqual(
    "confirm arrive confirm arrive accept propose edit pickup claim publish receive".split(
      " ",
    ),
  );
});
test("restart, lost response, same key race, access and malformed data", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "winter-")), "test.db");
  const { call } = await setup(file),
    key = randomUUID(),
    body = { id: "gift", rev: 1 };
  const results = await Promise.all(
    [1, 2, 3].map(() => call("lead", "receive", body, key)),
  );
  expect(new Set(results.map((x) => x.correlation)).size).toBe(1);
  await close();
  const next = await setup(file);
  expect(await next.call("lead", "receive", body, key)).toEqual(results[0]);
  await next.call("lead", "receive", { ...body, rev: 2 }, key, 409);
  await next.call("lead", "receive", body, undefined, 409);
  await next.call("park", "edit", edit, undefined, 403);
  await next.call("asha", "receive", body, undefined, 403);
  await next.call("none", "state", undefined, undefined, 401);
  for (const qty of [-1, 0, 1.2, 10001])
    await next.call("donor", "pledge", { qty, hub: "north" }, undefined, 422);
  await next.call(
    "donor",
    "pledge",
    { qty: 1, hub: "north", role: "lead" },
    undefined,
    422,
  );
  expect((await next.state()).version).toBe(1);
});
test("pre pickup and another owner", async () => {
  const { start, state, call } = await setup(),
    id = await start();
  await call("kabir", "pickup", { id, rev: 1 }, undefined, 403);
  await call("river", "edit", edit);
  expect((await state()).total).toMatchObject({ reserved: 40, available: 60 });
  await call("asha", "pickup", { id, rev: 1 }, undefined, 409);
  await call("river", "edit", { ...edit, rev: 2, target: 0 });
  expect((await state()).total.available).toBe(100);
});
test.each(["stock", "need", "same"])("race competing for %s", async (mode) => {
  const { call, state, receive, offer } = await setup();
  await receive();
  if (mode === "need") {
    const d = await call("donor", "pledge", { hub: "north", qty: 100 });
    await call("lead", "receive", { id: d.record, rev: 1 });
  }
  await call("park", "edit", { ...edit, id: "park", target: 70 });
  const a = await offer(mode === "stock" ? 70 : 30),
    b = mode === "stock" ? await offer(70, "park", "north", 2) : a;
  const res = await Promise.all(
    [a, b].map((id) => call("asha", "claim", { id, rev: 1 }, undefined, 0)),
  );
  expect(res.map((x) => x.status).sort()).toEqual([200, 409]);
  expect((await state()).total.reserved).toBe(mode === "stock" ? 70 : 30);
});
test("stale arrival, partial diversion, decline and physical return", async () => {
  const { call, start, state } = await setup(),
    id = await start();
  await call("asha", "pickup", { id, rev: 1 });
  const stop = (await state()).runs[0].stops[0].id;
  await call("asha", "arrive", { id, rev: 2, qty: 70, stop });
  await call("river", "edit", edit);
  await call("river", "confirm", { id, rev: 3, stop, qty: 70 }, undefined, 409);
  const plan = { id, rev: 4, qty: 10, need: "park", reason: "Gap" };
  await call("lead", "propose", plan);
  await call("park", "edit", { ...edit, id: "park", target: 0 });
  await call("asha", "accept", { id, rev: 5 }, undefined, 409);
  expect((await state()).runs[0].plan).toBeNull();
  await call("lead", "return", { id, rev: 6, qty: 30, reason: "Counted" });
  expect((await state()).total).toMatchObject({
    received: 100,
    available: 60,
    transit: 40,
  });
});
test("two hubs race for one need", async () => {
  const { call, state, offer } = await setup(":memory:", "city");
  for (const hub of ["east", "north"]) {
    const d = await call("donor", "pledge", { hub, qty: 70 });
    await call("lead", "receive", { id: d.record, rev: 1 });
  }
  await call("park", "edit", { ...edit, id: "park", target: 70 });
  const offers = [
    await offer(70, "park", "north", 2),
    await offer(70, "park", "east", 2),
  ];
  const results = await Promise.all(
    offers.map((id) => call("asha", "claim", { id, rev: 1 }, undefined, 0)),
  );
  expect(results.map((x) => x.status).sort()).toEqual([200, 409]);
  expect((await state()).total.reserved).toBe(70);
});
test.each(["cancel", "edit"])("pickup racing %s", async (a) => {
  const { start, call, state } = await setup(),
    id = await start();
  const [pickup, other] = await Promise.all([
    call("asha", "pickup", { id, rev: 1 }, undefined, 0),
    a === "cancel"
      ? call("asha", a, { id, rev: 1 }, undefined, 0)
      : call("river", a, edit),
  ]);
  const s = await state();
  if (a === "cancel") {
    expect([pickup.status, other.status].sort()).toEqual([200, 409]);
    expect(s.total.available).toBe(pickup.status === 200 ? 30 : 100);
  } else {
    expect(s.total.available).toBe(pickup.status === 200 ? 30 : 60);
    expect(s.runs[0].loose).toBe(pickup.status === 200 ? 30 : 0);
  }
  expect(s.total.transit + s.total.available + s.total.reserved).toBe(100);
});
test("accept versus reduction and partial new route", async () => {
  const { start, call, state } = await setup(),
    id = await start();
  await call("asha", "pickup", { id, rev: 1 });
  await call("river", "edit", edit);
  const plan = { id, qty: 15, rev: 3, need: "park", reason: "Split" };
  await call("lead", "propose", plan);
  const [a] = await Promise.all([
    call("asha", "accept", { id, rev: 4 }, undefined, 0),
    call("park", "edit", { ...edit, id: "park", target: 0 }),
  ]);
  expect([200, 409]).toContain(a.status);
  const s = await state();
  expect(s.runs[0].loose).toBe(30);
  expect(s.total.transit).toBe(70);
  if (s.runs[0].plan) await call("asha", "decline", { id, rev: s.runs[0].rev });
  await call("park", "edit", { ...edit, id: "park", rev: 2 });
  const rev = (await state()).runs[0].rev;
  await call("lead", "propose", { ...plan, rev });
  await call("asha", "accept", { id, rev: rev + 1 });
  expect((await state()).runs[0].loose).toBe(15);
});
test("declined proposal leaves custody unchanged", async () => {
  const { call, state } = await setup(":memory:", "city");
  const r = (await state()).runs[0];
  await call("lead", "propose", {
    id: r.id,
    rev: r.rev,
    need: "park",
    qty: 30,
    reason: "Shortage",
  });
  await call("asha", "decline", { id: r.id, rev: r.rev + 1 });
  expect((await state()).runs[0]).toMatchObject({ loose: 30, plan: null });
});
