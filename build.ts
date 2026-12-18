import { build } from "esbuild";
import {
  copyFileSync,
  readFileSync,
  readdirSync,
  existsSync,
  writeFileSync,
} from "node:fs";
const config = Object.fromEntries(
  ["Endpoint", "ClientId", "Authority", "Hosted"].map((k) => [
    k,
    process.env[k] || "",
  ]),
);
await build({
  entryPoints: ["lambda.ts"],
  bundle: true,
  platform: "node",
  format: "cjs",
  outfile: "dist/api/index.js",
  target: "node24",
  minify: true,
});
await build({
  entryPoints: ["ui.ts"],
  bundle: true,
  define: { LOCAL: "false", CONFIG: JSON.stringify(config) },
  outfile: "dist/web/app.js",
  minify: true,
});
for (const f of ["index.html", "style.css"]) copyFileSync(f, "dist/web/" + f);
if (!config.Endpoint)
  console.warn(
    "Cloud frontend unconfigured. Supply stack outputs before hosting.",
  );
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
let credits =
  "# Packages and notices\n\nOriginal WinterAid code and snowflake SVG. System fonts. No third-party data, tile sets, photos or reused relief software. Packages are unmodified, with runtime code bundled and minified by esbuild. Source links below include platform-specific dependencies from the lockfile.\n\n";
let notices = "";
for (const name of Object.keys(lock.packages).filter(Boolean)) {
  const item = lock.packages[name],
    pkg = name.split("node_modules/").at(-1)!;
  credits +=
    "- [" +
    pkg +
    " " +
    item.version +
    "](https://www.npmjs.com/package/" +
    pkg +
    "/v/" +
    item.version +
    ") · " +
    item.license +
    (item.dev ? " (tooling)" : "") +
    "\n";
  if (!item.dev && existsSync(name))
    for (const f of readdirSync(name).filter((f) =>
      /^(license|notice|copyright)([.].*)?$/i.test(f),
    ))
      notices +=
        "\n" +
        pkg +
        " " +
        item.version +
        " " +
        f +
        "\n" +
        readFileSync(name + "/" + f, "utf8") +
        "\n";
}
writeFileSync(
  "THIRD_PARTY.md",
  credits + "\nSee [bundled runtime notices](NOTICES.txt).\n",
);
for (const f of ["NOTICES.txt", "dist/api/NOTICES.txt", "dist/web/NOTICES.txt"])
  writeFileSync(f, notices);
writeFileSync("dist/api/package.json", JSON.stringify({ type: "commonjs" }));
