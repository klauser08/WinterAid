import { test, expect } from "vitest";
import { randomUUID } from "node:crypto";
import {
  distance,
  seed,
  applyCommand,
  parse,
  matches,
  invariant,
  stock,
} from "../core.ts";
import { api, type Store, type Change } from "../api.ts";
const time = "2026-12-18T03:00:00Z";
test("no weather, distance, identical ties, covered requests and SKU isolation", () => {
  const s = seed(false, "blankets", time);
  expect(matches(s)).toEqual([]);
  expect(distance("north", "north")).toBe(0);
  expect(distance("north", "river")).toBeCloseTo(3, 0);
  s.donations[0].status = "Received";
  s.donations[0].qty = 7;
  s.needs.push({ ...s.needs[0], id: "aaa" });
  const m = matches(s)[0];
  expect(m.need).toBe("aaa");
  expect(m.qty).toBe(7);
  expect(m.score).toBeCloseTo((35 + 25 + 0.1 * m.proximity) / 0.7);
  s.needs.forEach((n) => (n.target = 0));
  expect(matches(s)).toEqual([]);
  expect(stock(seed(false, "jackets", time)).received).toBe(0);
});
test("generated reserve and cancel sequences, reduction across multiple runs", () => {
  let s = seed(false, "blankets", time);
  const step = (actor: string, a: string, c: object) => {
    const x = applyCommand(
      s,
      actor,
      parse(a, c),
      time,
      randomUUID(),
      "blankets",
    );
    s = x.state;
    invariant(s);
    return x.result;
  };
  step("lead", "receive", { id: "gift", rev: 1 });
  function reserve(qty: number) {
    const id = step("lead", "publish", {
      hub: "north",
      need: "river",
      qty,
      rev: 1,
    }).record;
    return step("asha", "claim", { id, rev: 1 }).run;
  }
  for (let i = 1; i < 40; i++) {
    step("asha", "cancel", { id: reserve(1 + ((i * 13) % 70)), rev: 1 });
    expect(stock(s).available).toBe(100);
  }
  for (let i = 0; i < 2; i++)
    step("asha", "pickup", { id: reserve(25), rev: 1 });
  reserve(10);
  reserve(10);
  step("river", "edit", { id: "river", target: 15, rev: 1, reason: "recount" });
  expect(s.runs.slice(-4).map((r) => r.loose)).toEqual([10, 25, 0, 0]);
  expect(stock(s)).toMatchObject({ available: 50, reserved: 0, transit: 50 });
});
test("force two stale reads, retry version conflict and ambiguous commit", async () => {
  let s = seed(false, "blankets", time),
    calls = 0;
  const receipts = new Map<string, string>(),
    gate = Promise.withResolvers<void>();
  const db: Store = {
    async read(_, k) {
      return k === "STATE" ? JSON.stringify(s) : receipts.get(k);
    },
    async events() {
      return { cursor: "", data: [] };
    },
    async commit(_, k, v, x: Change) {
      if (++calls === 2) gate.resolve();
      await gate.promise;
      if (x.state.version !== s.version + 1)
        throw Object.assign(Error(), { name: "Conflict" });
      s = x.state;
      receipts.set(k, v);
      throw Object.assign(Error(), { name: "TimeoutError" });
    },
  };
  const call = () =>
    api(
      db,
      "test",
      "donor",
      "POST",
      new URL("http://localhost/api/v1/items/blankets/pledge"),
      '{"hub":"north","qty":3}',
      randomUUID(),
    );
  await Promise.all([call(), call()]);
  expect(calls).toBe(3);
  expect(s.version).toBe(2);
  expect(receipts.size).toBe(2);
});
