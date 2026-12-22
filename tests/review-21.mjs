// Exercise the actual production-candidate bundle. All network traffic is intercepted.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const skid = resolve(process.argv[2] ?? "../skidmatch");
const { chromium, webkit } = createRequire(skid + "/scripts/mobile192.mjs")(
  "playwright",
);
const read = (path) => readFileSync(skid + "/preview/" + path, "utf8");
const pages = process.env.PAGES_CANDIDATE;
const endpoint = pages ? "/functions/v1/skidmatch-v23" : "/integration-api";
const bundle = (path) =>
  pages ? readFileSync(resolve(pages, path), "utf8") : read("review21/" + path);
const review = bundle("index.html").replace(
    /"url":"https:\/\/[a-z0-9]+\.supabase\.co\/functions\/v1\/skidmatch-v23","key":"sb_publishable_[\w-]+"/,
    '"url":"https://edge.invalid/functions/v1/skidmatch-v23","key":"fixture-key"',
  ),
  demo = read("integration201/index.html");
let clean = review.slice(0, review.indexOf("<script src=")) +
  demo
    .slice(
      demo.indexOf('<meta http-equiv="Content-Security-Policy"'),
      demo.indexOf("<meta charset="),
    )
    .replace("connect-src 'none'", "connect-src 'self' https://edge.invalid")
    .replace("script-src 'unsafe-inline'", "script-src 'self' 'unsafe-inline'")
    .replace("style-src 'unsafe-inline'", "style-src 'self' 'unsafe-inline'")
    .replace(
      "auth:{onAuthStateChange",
      "auth:{async getSession(){return {data:{session:{user:{id:'fixture-A'},access_token:'fixture'}}}},onAuthStateChange",
    ) +
  review
    .slice(review.indexOf("<meta charset="))
    .replaceAll("localStorage.", "demoStorage.")
    .replace(
      "<body>",
      '<body><button id="loginFixture" onclick="testAccount(\'A\')">Testkonto</button>',
    );
assert.ok(!clean.includes("sb_publishable_"));
if (pages) {
  clean = clean
    .replace(/const activityOwner='[^']+';/, "const activityOwner='fixture-A';")
    .replace(
      "functions:{invoke:async()=>({data:{status:'not_due'}})}",
      `functions:{invoke:async(name,options)=>{
 window.autoCalls??=[]
 window.autoCalls.push([name,options])
 return {data:{status:'not_due',summary:{inserted:0,review:0}}}
}}`,
    );
}
for (
  const engine of process.env.SYSTEM_CHROMIUM ? [chromium] : [chromium, webkit]
) {
  const b = await engine.launch({
    executablePath: process.env.SYSTEM_CHROMIUM,
  });
  try {
    const p = await b.newPage({ viewport: { width: 375, height: 812 } });
    p.setDefaultTimeout(6500);
    if(process.env.LEGACY_TEST==="1")await p.addInitScript(()=>{
      const attach=Element.prototype.attachShadow;
      Element.prototype.attachShadow=function(options){return attach.call(this,{...options,mode:"open"})};
    });
    const seen = [],
      errors = [];
    p.on("pageerror", (e) => errors.push(e.name));
    await p.route("**/*", (route) => {
      const req = route.request(),
        u = new URL(req.url());
      if (
        u.origin !== "https://app.invalid" &&
        !(
          pages &&
          u.origin === "https://edge.invalid" &&
          u.pathname === endpoint
        )
      ) {
        return route.abort();
      }
      if (u.pathname === "/") {
        return route.fulfill({
          body: clean,
          contentType: "text/html; charset=utf-8",
        });
      }
      if (["/skidmatch21.css", "/skidmatch21.mjs"].includes(u.pathname)) {
        return route.fulfill({
          body: bundle(u.pathname.slice(1)),
          contentType: u.pathname.endsWith(".css")
            ? "text/css"
            : "text/javascript",
        });
      }
      if (u.pathname === endpoint) {
        const headers = {
          "access-control-allow-origin": "https://app.invalid",
          "access-control-allow-headers": "authorization,apikey,content-type",
          "access-control-allow-methods": "POST",
        };
        if (req.method() === "OPTIONS") {
          return route.fulfill({ status: 204, headers });
        }
        if (pages) {
          assert.equal(req.headers().authorization, "Bearer fixture");
          assert.equal(req.headers().apikey, "fixture-key");
          assert.equal(req.headers().cookie, undefined);
        }
        const { action } = req.postDataJSON();
        seen.push(action);
        const payload = {
          open: { id: "one", owner: "fixture-skid", subject: "fixture-A" },
          registry: {
            ski_pairs: [],
            ski_models: [],
            athletes: [],
            test_courses: [],
          },
          history: [],
        };
        if (process.env.LEGACY_TEST === "1") {
          const created_by = "fixture-skid";
          const keys = ["a", "b"];
          payload.registry.ski_pairs = keys.map((id) => ({
            id,
            created_by,
            pair_code: "Pair " + id,
            is_available: true,
            model_id: "model",
          }));
          payload.registry.ski_models = [{
            id: "model",
            discipline: "skate",
            created_by,
          }];
          if (action === "history") {
            assert.equal(req.postDataJSON().includeLegacy, true);
          }
          const old = {
            created_by,
            id: "legacy:fixture",
            legacy: true,
            session_name: "Fixture",
            tested_at: "2020-02-02T10:00:00Z",
            discipline: "skate",
            snow_type: "artificial",
            snow_condition: "coarse",
            snow_moisture: "dry",
            track_condition: "soft",
            air_temp_c: -3,
            snow_temp_c: -4,
            ab: 120,
            bc: 95,
            area_weather: { air: -2, humidity: 85, rain: 0, wind: 2 },
            test_results: keys.flatMap((ski_pair_id) =>
              [1, 2, 3].map((ordinal) => ({
                ordinal,
                started: "2020-02-02T10:01:00Z",
                gps: { version: 1, abM: 113.93, bcM: 112.6, abS: 16, bcS: 12, offset: -0.5 },
                speeds: Array.from({length: 29}, (_, i) => 12 + i / 2),
                created_by,
                ski_pair_id,
                athlete_id: "one",
                abS: 15,
                bcS: ski_pair_id === "a" ? 11 : 10,
                valid_for_comparison: true,
              }))
            ),
          };
          payload.history = [old, old];
        }
        return route.fulfill({ headers, json: payload[action] ?? {} });
      }
      return route.abort();
    });
    await p.goto("https://app.invalid/");
    await p.locator("#loginFixture").click();
    if (pages) {
      await p.waitForFunction(() => window.autoCalls?.length === 1);
      assert.deepEqual(await p.evaluate(() => window.autoCalls), [
        ["garmin-concept2-auto-sync", { body: {} }],
      ]);
      await p.locator("#trainingTab").click();
      await p.locator("#trainingView").waitFor();
    }
    await p.locator("#skidmatchTab").click();
    await p
      .waitForResponse(
        (r) =>
          r.url().endsWith(endpoint) &&
          r.request().method() === "POST" &&
          r.request().postDataJSON().action === "history",
        { timeout: 4500 },
      )
      .catch(() => {});
    assert.deepEqual(seen, ["open", "registry", "history"]);
    if (process.env.LEGACY_TEST === "1") {
      const panel = p.locator("#skidmatchView");
      await panel.getByText("Historik", { exact: true }).click();
      await panel.getByText(/6 glidåk/).waitFor();
      assert.equal(
        await panel.locator("article:visible").locator("meter").count(),
        12,
      );
      assert.equal(await panel.locator("article:visible canvas[role=img]").count(), 6);
      await panel.locator("article:visible details summary").first().click();
      await panel.locator("article:visible").getByText(/Manuellt original/).first().waitFor();
      await panel.locator("article:visible").getByText(/Gemensamma GPS-markeringar/).first().waitFor();
      await panel.getByText(/uppskattning vid testbanan/).first().waitFor();
      await panel.getByText("Skidhistorik", { exact: true }).click();
      await panel.getByText(/Fixture · 2020/).waitFor();
      await panel.getByText("Inför loppet", { exact: true }).click();
      await panel.getByText(/Historiskt riktmärke/).waitFor();
    }
    if (pages) {
      assert.equal(await p.locator("#trainingView").isHidden(), true);
      await p.locator("#programTab").click();
      await p.locator("#programView").waitFor();
      assert.equal(await p.locator("#skidmatchView").isHidden(), true);
      await p.locator("#trainingTab").click();
      await p.locator("#trainingView").waitFor();
      await p.locator("#skidmatchTab").click();
      await p.waitForFunction(
        () => !document.querySelector("#skidmatchView").hidden,
      );
      for (let i = 0; i < 50 && seen.length < 6; i++) {
        await p.waitForTimeout(100);
      }
      assert.deepEqual(seen, [
        "open",
        "registry",
        "history",
        "open",
        "registry",
        "history",
      ]);
      assert.equal(await p.evaluate(() => window.autoCalls.length), 1);
    }
    await p.locator("#skidmatchView > button").click();
    await p.locator("#skidmatchLogout").waitFor();
    assert.equal(await p.locator("#skidmatchView").isHidden(), true);
    await p.locator("#skidmatchLogout").click();
    await p.locator("#skidmatchTab").waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
    console.log(
      engine.name(),
      pages ? "23 Pages candidate passed" : "21 candidate passed",
    );
  } finally {
    await b.close();
  }
}
