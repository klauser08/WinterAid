import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { dynamo, client } from "./dynamo.ts";
import { api, type Store } from "./api.ts";
import { people, skus, seed, applyCommand, parse, type State } from "./core.ts";
const { TABLE, NETWORK, AWS_REGION, Endpoint, PoolId, WINTER_ALLOW } =
    process.env,
  mode = process.argv[2];
assert(
  TABLE &&
    AWS_REGION &&
    NETWORK &&
    /^[a-z0-9-]{4,40}$/.test(NETWORK) &&
    WINTER_ALLOW === mode + "@" + TABLE + "@" + NETWORK,
  "Set explicit action, table, region and network approval",
);
const db = dynamo(TABLE);
const ns = "NETWORK#" + (mode === "test" ? "test-" + randomUUID() : NETWORK);
const entry = (PK: string, SK: string, v: string, ver = 0) => ({
  Put: {
    TableName: TABLE,
    Item: { PK, SK, v, ver },
    ConditionExpression: "attribute_not_exists(PK)",
  },
});
if (mode === "seed" || mode === "test") {
  const time = new Date().toISOString();
  await client.send(
    new TransactWriteCommand({
      TransactItems: skus.map((s) =>
        entry(ns + "#ITEM#" + s, "STATE", JSON.stringify(seed(false, s, time))),
      ),
    }),
  );
  console.log("Created", ns);
  if (mode === "test") {
    const pk = ns + "#ITEM#blankets",
      command = parse("receive", { id: "gift", rev: 1 });
    const first = JSON.parse((await db.read(pk, "STATE"))!) as State;
    const x = applyCommand(
      first,
      "lead",
      command,
      time,
      randomUUID(),
      "blankets",
    );
    const key = "IDEM#lead#" + randomUUID();
    await db.commit(pk, key, "{}", x);
    await assert.rejects(
      db.commit(
        pk,
        "unused",
        "{}",
        applyCommand(first, "lead", command, time, randomUUID(), "blankets"),
      ),
      { name: "TransactionCanceledException" },
    );
    assert.equal(await db.read(pk, "unused"), undefined);
    assert.equal((await db.events(pk, "", 10)).data.length, 1);
    const url = (a: string) =>
      new URL("https://example.invalid/api/v1/items/blankets/" + a);
    const post = (store: Store, actor: string, a: string, b: object) =>
      api(
        store,
        ns.slice(8),
        actor,
        "POST",
        url(a),
        JSON.stringify(b),
        randomUUID(),
      );
    const offer = await post(db, "lead", "publish", {
      need: "river",
      hub: "north",
      qty: 70,
      rev: 1,
    });
    let count = 0;
    const barrier = Promise.withResolvers<void>();
    const racing: Store = {
      ...db,
      async commit(...args) {
        if (++count === 2) barrier.resolve();
        await Promise.race([
          barrier.promise,
          new Promise((_, reject) => setTimeout(reject, 4000).unref()),
        ]);
        return db.commit(...args);
      },
    };
    const results = await Promise.allSettled(
      ["asha", "kabir"].map((u) =>
        post(racing, u, "claim", { id: offer.record, rev: 1 }),
      ),
    );
    assert.equal(
      results.filter((r) => r.status === "rejected" && r.reason.status === 409)
        .length,
      1,
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    assert.equal((await db.events(pk, "", 10)).data.length, 3);
    console.log("DynamoDB conditional rollback and claim race passed", ns);
  }
} else if (mode === "member") {
  const alias = process.argv[3];
  assert(
    Object.hasOwn(people, alias) &&
      alias !== "hill" &&
      PoolId &&
      PoolId.startsWith(AWS_REGION + "_"),
  );
  const account = JSON.parse(
    execFileSync(
      "aws",
      [
        "cognito-idp",
        "admin-get-user",
        "--region",
        AWS_REGION,
        "--user-pool-id",
        PoolId,
        "--username",
        "winter-" + alias,
        "--output",
        "json",
      ],
      { encoding: "utf8" },
    ),
  );
  const sub = account.UserAttributes.find(
    (a: { Name: string }) => a.Name === "sub",
  )?.Value;
  assert(account.Enabled && sub && account.Username === "winter-" + alias);
  await client.send(
    new TransactWriteCommand({
      TransactItems: [
        entry(ns, "MEMBER#" + sub, alias),
        entry(ns, "ALIAS#" + alias, sub),
      ],
    }),
  );
  console.log("Mapped", alias);
} else if (mode === "smoke") {
  assert(
    Endpoint &&
      new RegExp(
        "^https://[a-z0-9]+[.]execute-api[.]" +
          AWS_REGION +
          "[.]amazonaws[.]com$",
      ).test(Endpoint),
  );
  assert.equal((await fetch(Endpoint + "/api/v1/health")).status, 200);
  assert.equal(
    (await fetch(Endpoint + "/api/v1/items/blankets/state")).status,
    401,
  );
  for (const sku of skus) assert(await db.read(ns + "#ITEM#" + sku, "STATE"));
  console.log("Health, anonymous denial and state presence passed");
} else throw Error("Unknown operator action");
