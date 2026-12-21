// Generate a separate candidate without touching the deployed index.
import "./build-skidmatch-201.mjs";
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { resolve, join } from "node:path";
const base = resolve(process.argv[2], "preview/review21");
const out = resolve(process.argv[3]);
if (!out.startsWith("/tmp/")) throw Error("Isolated output required");
mkdirSync(out, { recursive: true });
const html = readFileSync(join(base, "index.html"), "utf8");
const [, url, key] =
  html.match(
    /const vasaloppDB = window\.supabase\?\.createClient\(\s*'(https:\/\/[a-z0-9]+\.supabase\.co)',\s*'(sb_publishable_[\w-]+)'/,
  ) ?? [];
if (!url || !key || html.split("return embed(el,options)").length !== 2)
  throw Error("Review app configuration");
const edge = { url: url + "/functions/v1/skidmatch-v23", key };
writeFileSync(
  join(out, "index.html"),
  html.replace(
    "return embed(el,options)",
    "return embed(el,{...options,edge:" + JSON.stringify(edge) + "})",
  ),
);
for (const f of ["skidmatch21.mjs", "skidmatch21.css"])
  copyFileSync(join(base, f), join(out, f));
import { fileURLToPath } from "node:url";
const vendor = "supabase-2.120.0.umd.js";
mkdirSync(join(out, "vendor"), { recursive: true });
copyFileSync(
  fileURLToPath(new URL("../vendor/" + vendor, import.meta.url)),
  join(out, "vendor", vendor),
);
