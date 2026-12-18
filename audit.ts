import { DatabaseSync } from "node:sqlite";
import { unmarshall } from "@aws-sdk/util-dynamodb";
import { strict as assert } from "node:assert";
import { invariant, stock, type State } from "./core.ts";
import type { Change } from "./api.ts";

export function audit(file: string) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const p = "NETWORK#story#ITEM#blankets";
    const rows = db
      .prepare("SELECT k,v FROM ledger WHERE p=? ORDER BY k")
      .all(p);
    const events: Change["event"][] = [];
    const receipts = new Map<string, Change["result"]>();
    let state: State | undefined;
    for (const row of rows) {
      const raw = JSON.parse(String(row.v));
      assert(raw.PK?.S, "Record a fresh story on the new server first.");
      const item = unmarshall(raw);
      assert.equal(item.PK, p);
      assert.equal(item.SK, String(row.k));
      const data = JSON.parse(item.v);
      if (item.SK === "STATE") {
        state = data;
        assert.equal(item.ver, data.version);
      } else if (item.SK.startsWith("EVENT#")) {
        assert(item.SK.endsWith("#" + data.correlation));
        events.push(data);
      } else if (item.SK.startsWith("IDEM#"))
        receipts.set(data.result.correlation, data.result);
    }
    assert(state);
    invariant(state);
    assert.equal(events.length, state.version);
    assert.equal(receipts.size, events.length);
    for (const [i, e] of events.entries()) {
      assert.equal(e.version, i + 1);
      if (i) assert.deepEqual(events[i - 1].after, e.before);
      const result = receipts.get(e.correlation);
      assert(result);
      for (const [key, value] of Object.entries(result))
        assert.deepEqual(e[key as keyof typeof e], value);
    }
    const totals = stock(state);
    for (const [k, v] of Object.entries(totals))
      assert.equal(events.at(-1)!.after[k as keyof typeof totals], v);
    return { events, totals };
  } finally {
    db.close();
  }
}
if (import.meta.main) {
  console.log(
    "WinterAid | AWS SDK for JavaScript v3 | DynamoDB JSON in local SQLite",
  );
  const { events, totals } = audit(process.env.WINTER_DB || "winter.db");
  for (const e of events)
    console.log(
      e.version,
      e.action,
      e.qty,
      e.correlation,
      "available",
      e.after.available,
      "reserved",
      e.after.reserved,
      "held",
      e.after.held,
    );
  console.log(
    events.length,
    "events matched to retry receipts. Custody totals verified.",
    totals,
  );
}

