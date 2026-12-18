import { test, expect, vi, afterEach } from "vitest";
import { handler } from "../lambda.ts";
import { client, dynamo } from "../dynamo.ts";
import { seed, parse, applyCommand } from "../core.ts";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});
test("Lambda fails closed without config and rejects ID tokens", async () => {
  const event = {
    rawPath: "/api/v1/items/blankets/state",
    rawQueryString: "",
    headers: {},
    requestContext: {
      requestId: "fixture",
      http: { method: "GET" },
      authorizer: {
        jwt: {
          claims: {
            token_use: "id",
            iss: "issuer",
            client_id: "client",
            sub: "subject",
            scope: "openid",
          },
        },
      },
    },
  };
  vi.stubEnv("TABLE", "");
  expect((await handler(event)).statusCode).toBe(503);
  vi.stubEnv("TABLE", "fixture");
  vi.stubEnv("CLIENT", "client");
  vi.stubEnv("ISSUER", "issuer");
  vi.stubEnv("NETWORK", "story");
  expect((await handler(event)).statusCode).toBe(401);
  const send = vi.spyOn(client, "send").mockResolvedValue({} as never);
  event.requestContext.authorizer.jwt.claims.token_use = "access";
  expect((await handler(event)).statusCode).toBe(403);
  expect(send).toHaveBeenCalledTimes(1);
});
test("SDK request shape has three distinct conditional puts", async () => {
  const send = vi.spyOn(client, "send").mockResolvedValue({} as never);
  const db = dynamo("fixture"),
    time = new Date().toISOString();
  await db.commit(
    "network",
    "IDEM#lead#test",
    "{}",
    applyCommand(
      seed(false, "blankets", time),
      "lead",
      parse("receive", { id: "gift", rev: 1 }),
      time,
      "evt",
      "blankets",
    ),
  );
  const input = send.mock.calls[0][0].input as {
    TransactItems: {
      Put: { Item: { SK: string }; ConditionExpression: string };
    }[];
  };
  expect(input.TransactItems.map((x) => x.Put.Item.SK)).toEqual([
    "STATE",
    "EVENT#000000000001#evt",
    "IDEM#lead#test",
  ]);
  expect(input.TransactItems.every((x) => x.Put.ConditionExpression)).toBe(
    true,
  );
});
