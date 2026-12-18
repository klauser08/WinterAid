import { api, failure } from "./api.ts";
import { dynamo } from "./dynamo.ts";
import { check, people } from "./core.ts";
export async function handler(e: {
  rawPath: string;
  rawQueryString: string;
  headers: Record<string, string>;
  body?: string;
  requestContext: {
    requestId: string;
    http: { method: string };
    authorizer?: { jwt: { claims: Record<string, string> } };
  };
}) {
  const start = Date.now(),
    ctx = e.requestContext,
    claims = ctx.authorizer?.jwt.claims;
  let statusCode = 200,
    data: unknown;
  try {
    if (e.rawPath === "/api/v1/health") data = { ok: true };
    else {
      const { TABLE, NETWORK, CLIENT, ISSUER } = process.env;
      check(TABLE && NETWORK && CLIENT && ISSUER, 503);
      check(
        claims?.token_use === "access" &&
          claims.client_id === CLIENT &&
          claims.iss === ISSUER &&
          claims.sub &&
          claims.scope.split(" ").includes("openid"),
        401,
      );
      const db = dynamo(TABLE),
        user = await db.read("NETWORK#" + NETWORK, "MEMBER#" + claims.sub);
      check(user && Object.hasOwn(people, user), 403, "Membership required");
      data = await api(
        db,
        NETWORK,
        user,
        ctx.http.method,
        new URL(e.rawPath + "?" + e.rawQueryString, "https://local.invalid"),
        e.body || "",
        e.headers["idempotency-key"],
      );
    }
  } catch (err) {
    const f = failure(err);
    statusCode = f.status;
    data = f;
  }
  console.log(
    JSON.stringify({
      requestId: ctx.requestId,
      outcome: statusCode,
      action: /^\/api\/v1\/items\/(blankets|jackets)\/[a-z]{1,15}$/.test(
        e.rawPath,
      )
        ? e.rawPath.split("/").pop()
        : "other",
      correlation: (data as { correlation?: string }).correlation,
      ms: Date.now() - start,
    }),
  );
  return {
    statusCode,
    headers: {
      "content-type": "application/json",
      "cache-control": "no-store",
    },
    body: JSON.stringify(data),
  };
}
