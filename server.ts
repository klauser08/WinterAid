import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync, existsSync } from "node:fs";
import { buildSync } from "esbuild";
import { api, prefix, failure, type Store } from "./api.ts";
import { encode, decode, records } from "./ledger.ts";
import { check, seed, people, skus } from "./core.ts";
export function local(file: string) {
  const sql = new DatabaseSync(file);
  sql.exec(
    "PRAGMA busy_timeout=4000; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS ledger(p TEXT,k TEXT,v TEXT,ver INTEGER,PRIMARY KEY(p,k))",
  );
  const put = sql.prepare("INSERT INTO ledger VALUES(?,?,?,?)");
  for (const network of ["story", "city"])
    for (const sku of skus)
      sql
        .prepare("INSERT OR IGNORE INTO ledger VALUES(?,?,?,?)")
        .run(
          "NETWORK#" + network + "#ITEM#" + sku,
          "STATE",
          JSON.stringify(
            seed(network === "city", sku, new Date().toISOString()),
          ),
          network === "city" && sku === "blankets" ? 4 : 0,
        );
  const db: Store = {
    async read(p, k) {
      const raw = sql
        .prepare("SELECT v FROM ledger WHERE p=? AND k=?")
        .get(p, k)?.v as string | undefined;
      return raw === undefined ? undefined : decode(raw);
    },
    async events(p, k, l) {
      const rows = sql
        .prepare(
          "SELECT k,v FROM ledger WHERE p=? AND k LIKE 'EVENT#%' AND k<? ORDER BY k DESC LIMIT ?",
        )
        .all(p, k || "F", l);
      return {
        data: rows.map((r) => JSON.parse(decode(String(r.v)))),
        cursor: rows.length === l ? String(rows.at(-1)?.k) : "",
      };
    },
    async commit(p, k, v, x) {
      const [state, event, receipt] = records(p, k, v, x);
      sql.exec("BEGIN IMMEDIATE");
      try {
        if (
          !sql
            .prepare(
              "UPDATE ledger SET v=?,ver=? WHERE p=? AND k='STATE' AND ver=?",
            )
            .run(encode(state), x.state.version, p, x.state.version - 1).changes
        )
          throw Object.assign(Error(), { name: "Conflict" });
        put.run(p, receipt.SK, encode(receipt), 0);
        put.run(p, event.SK, encode(event), 0);
        sql.exec("COMMIT");
      } catch (e) {
        sql.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const sessions = new Map<string, string[]>();
  const server = createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/json");
    try {
      const host = "127.0.0.1:" + req.socket.localPort,
        origin = "http://" + host;
      check(
        req.headers.host === host &&
          (!req.headers.origin || req.headers.origin === origin) &&
          (!req.headers["sec-fetch-site"] ||
            ["none", "same-origin"].includes(
              String(req.headers["sec-fetch-site"]),
            )),
        403,
      );
      const url = new URL(req.url!, origin),
        path = url.pathname;
      if (["/", "/index.html", "/app.js", "/style.css"].includes(path)) {
        res.setHeader(
          "Content-Type",
          path.endsWith(".js")
            ? "application/javascript"
            : path.endsWith("css")
              ? "text/css"
              : "text/html",
        );
        return res.end(
          readFileSync(
            path === "/app.js"
              ? "dist/local.js"
              : path === "/style.css"
                ? "style.css"
                : "index.html",
          ),
        );
      }
      let raw = "";
      req.setEncoding("utf8");
      for await (const chunk of req) {
        raw += chunk;
        check(raw.length <= 4096, 400);
      }
      if (path === prefix + "health") return res.end('{"ok":true}');
      if (path === prefix + "session" && req.method === "POST") {
        const [network, user, extra] = raw.split("/");
        check(
          !extra &&
            ["story", "city"].includes(network) &&
            Object.hasOwn(people, user) &&
            (user !== "hill" || network === "city"),
          403,
        );
        const token = randomUUID();
        sessions.set(token, [network, user]);
        return res.end(JSON.stringify({ token }));
      }
      const [network, user] =
        sessions.get(
          req.headers.authorization?.replace(/^Bearer /, "") || "",
        ) || [];
      res.end(
        JSON.stringify(
          await api(
            db,
            network,
            user,
            req.method!,
            url,
            raw,
            String(req.headers["idempotency-key"] || ""),
          ),
        ),
      );
    } catch (e) {
      const f = failure(e);
      res.statusCode = f.status;
      res.end(JSON.stringify(f));
    }
  });
  server.on("close", () => sql.close());
  return server;
}
if (import.meta.main) {
  const server = local(process.env.WINTER_DB || "winter.db");
  if (process.argv[2] !== "seed") {
    buildLocal();
    const port = Number(process.env.PORT || 4173);
    server.listen(port, "127.0.0.1", () =>
      console.log("http://127.0.0.1:" + port),
    );
  }
}

export function buildLocal() {
  if (existsSync("ui.ts"))
    buildSync({
      entryPoints: ["ui.ts"],
      bundle: true,
      outfile: "dist/local.js",
      define: { LOCAL: "true" },
    });
}
