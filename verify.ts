import { execFileSync } from "node:child_process";
for (const script of [
  "typecheck",
  "lint",
  "test",
  "test:e2e",
  "build",
  "infra:validate",
])
  execFileSync(process.execPath, [process.env.npm_execpath!, "run", script], {
    stdio: "inherit",
  });
