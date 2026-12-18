import { parse } from "yaml";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
const t = parse(readFileSync("template.yaml", "utf8"));
const r = t.Resources;
assert.equal(t.Transform, "AWS::Serverless-2016-10-31");
assert.equal(r.Api.Properties.Runtime, "nodejs24.x");
assert.equal(r.Gateway.Properties.Auth.DefaultAuthorizer, "PoolJWT");
assert.equal(r.Client.Properties.GenerateSecret, false);
assert.equal(r.Ledger.Properties.BillingMode, "PAY_PER_REQUEST");
assert(!readFileSync("dist/api/index.js", "utf8").includes("node:sqlite"));
assert(!readFileSync("dist/web/app.js", "utf8").includes("/api/v1/session"));
console.log("Static template and bundle checks passed");
const sam =
  process.platform === "win32" && spawnSync("where.exe", ["sam"]).status
    ? { error: true, status: null }
    : spawnSync("sam", ["validate", "--lint", "--region", "ap-south-1"], {
        stdio: "inherit",
        shell: process.platform === "win32",
      });
if (
  sam.error ||
  (sam.status === 1 &&
    process.platform === "win32" &&
    spawnSync("where.exe", ["sam"]).status)
)
  console.warn("SAM CLI unavailable, lint skipped");
else process.exitCode = sam.status ?? 1;
