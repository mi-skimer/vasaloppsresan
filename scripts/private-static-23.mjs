// Export only the four allowlisted, data-free assets from the private shell.
import { privateServer } from "./private-23.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const [skid, cert, key, out] = process.argv.slice(2);
const server = privateServer(skid, cert, key);
mkdirSync(resolve(out, "vendor"), { recursive: true });
for (
  const file of [
    "index.html",
    "skidmatch21.css",
    "skidmatch21.mjs",
    "vendor/supabase-2.120.0.umd.js",
  ]
) {
  let policy;
  server.emit("request", {
    url: file === "index.html" ? "/" : "/" + file,
    method: "GET",
    headers: { host: "127.0.0.1:4230" },
  }, {
    setHeader(k, v) {
      if (k === "content-security-policy") {
        policy = v.replace("frame-ancestors 'none';", "");
      }
    },
    end(data) {
      if (file === "index.html") {
        if (!policy || !/<head>/i.test(data)) throw Error();
        data = data.replace(
          /<head>/i,
          '<head><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="' +
            policy + '">',
        );
      }
      writeFileSync(resolve(out, file), data);
    },
  });
}
