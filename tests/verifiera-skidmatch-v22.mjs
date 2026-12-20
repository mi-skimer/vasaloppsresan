// Kör från det färdigbyggda Skidmatch 22.0-projektet med Node 24.
// node ../vasaloppsresan/tests/verifiera-skidmatch-v22.mjs /absolut/config.json /absolut/backupnyckel /absolut/arkiv
// Testa endast en befintlig krypterad kall kopia skapad med host/transfer.mjs.
// Skapar en skyddad engångskatalog vid arkivet. Ingen ändring av källan.
// Inga sessionsfiler eller riktiga inloggningar används i kontrollen.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { realpathSync, readFileSync, statSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { createHash } from "node:crypto";
import { once } from "node:events";
process.umask(0o077);
const check = (v) => {
  if (!v) throw Error();
};
const tables = [
  "test_sessions",
  "test_results",
  "run_speed_samples",
  "test_courses",
  "athletes",
  "ski_models",
  "ski_pairs",
  "lab_revisions",
  "lab_links",
];
async function snapshot(db) {
  const h = createHash("sha256");
  for (const t of tables) {
    const res = await db.query(
      "select to_jsonb(x)::text as v from " + t + " x order by 1",
    );
    h.update(JSON.stringify([t, res.rows]));
  }
  return h.digest("hex");
}
let temporary;
let stage = "indata";
try {
  check(process.argv.length === 5);
  const [configPath, key, archive] = process.argv
    .slice(2)
    .map((p) => realpathSync(p));
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  const original = realpathSync(config.directory);
  const folder = dirname(archive);
  check(
    ![folder, key, configPath].some(
      (p) => p === original || p.startsWith(original + "/"),
    ),
  );
  check(!(statSync(folder).mode & 0o077));
  check(existsSync("preview/owner-shell.mjs"));
  check(existsSync("preview/isolated.mjs"));
  check(archive !== configPath && archive !== key);
  stage = "återläsning, ägarkontroll och RLS";
  temporary = mkdtempSync(join(folder, "v22-verify-"));
  const restore = join(temporary, "restored");
  execFileSync(
    process.execPath,
    ["host/transfer.mjs", "restore", key, archive, restore, configPath],
    { stdio: "pipe" },
  );
  check(
    existsSync(join(restore, "PG_VERSION")) &&
      !(statSync(restore).mode & 0o077),
  );
  const { PGlite } = createRequire(resolve("host/package.json"))(
    "@electric-sql/pglite",
  );
  const { createHost } = await import(
    pathToFileURL(resolve("host/server.mjs"))
  );
  const { history, profiles } = await import(
    pathToFileURL(resolve("host/store.mjs"))
  );
  stage = "decemberpass och mätserier";
  const db0 = new PGlite(restore);
  let before;
  try {
    before = await snapshot(db0);
    const links = await db0.query(
      "select 1 from lab_links where created_by=$1 and subject=$2 and issuer=$3 and skid_issuer=$4",
      [
        config.skid.owner,
        config.garmin.owner,
        config.garmin.baseUrl,
        config.skid.baseUrl,
      ],
    );
    check(links.rows.length === 1);
    const invalid = await db0.query(
      `select 1 from test_results r where r.original_measurement->'profile' is null or jsonb_array_length(r.original_measurement->'profile') is distinct from (select count(*) from run_speed_samples m where m.test_result_id=r.id) limit 1`,
    );
    check(!invalid.rows.length);
    const dayCounts = await db0.query(
      `select (s.tested_at at time zone 'Europe/Stockholm')::date::text as day,count(*)::int as n,count(distinct r.test_order)::int as unique_runs from test_sessions s join test_results r on r.test_session_id=s.id where s.created_by=$1 group by s.id,1`,
      [config.skid.owner],
    );
    for (const [day, n] of [
      ["2026-12-18", 15],
      ["2026-12-20", 22],
    ])
      check(
        dayCounts.rows.some(
          (r) => r.day === day && r.n === n && r.unique_runs === n,
        ),
      );
  } finally {
    await db0.close();
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    stage = "privat testvärd och version";
    const { server, db } = await createHost({
      ...config,
      directory: restore,
      shared: true,
      demo: false,
      sessionDisk: undefined,
    });
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const origin = "http://127.0.0.1:" + server.address().port;
      const cfg = await (await fetch(origin + "/config")).json();
      check(cfg.live === true && cfg.shared === true);
      check(
        (await (await fetch(origin + "/")).text()).includes(
          "Skidmatch " + (process.env.SKIDMATCH_VERIFY_VERSION ?? "22.0"),
        ),
      );
      stage = "nekad anonym åtkomst";
      for (const action of [
        "history",
        "registry",
        "profiles",
        "search",
        "save",
        "revise",
      ]) {
        const r = await fetch(origin + "/api", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: config.origin,
          },
          body: JSON.stringify({ action }),
        });
        check([401, 403].includes(r.status));
      }
      stage = "innehåll efter omstart";
      const rows = await history(db, config.skid.owner);
      check(rows.length >= 2);
      for (const s of rows) {
        const p = await profiles(db, config.skid.owner, s.id);
        check(
          p.length === s.test_results.length &&
            p.every((r) => r.profile?.length > 0),
        );
      }
      check((await snapshot(db)) === before);
    } finally {
      await new Promise((r) => server.close(r));
      await db.close();
    }
  }
  console.log(
    "Godkänd kontroll av kopian. Båda decemberpassen, data efter omstart, version, privat läge och åtkomstskydd verifierades. Ägarinloggning och Garmin återstår.",
  );
} catch {
  console.error(
    "Kontrollen avbröts vid " + stage + ". Behåll den tidigare värden.",
  );
  process.exitCode = 1;
} finally {
  if (temporary) {
    try {
      rmSync(temporary, { recursive: true });
    } catch {
      console.error(
        "Kunde inte städa den lokala kontrollkopian i arkivkatalogen.",
      );
      process.exitCode = 1;
    }
  }
}
