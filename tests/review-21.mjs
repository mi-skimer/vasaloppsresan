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
const review = read("review21/index.html"),
  demo = read("integration201/index.html");
const clean =
  review.slice(0, review.indexOf("<script src=")) +
  demo
    .slice(
      demo.indexOf('<meta http-equiv="Content-Security-Policy"'),
      demo.indexOf("<meta charset="),
    )
    .replace("connect-src 'none'", "connect-src 'self'")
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
for (const engine of process.env.SYSTEM_CHROMIUM
  ? [chromium]
  : [chromium, webkit]) {
  const b = await engine.launch({
    executablePath: process.env.SYSTEM_CHROMIUM,
  });
  try {
    const p = await b.newPage({ viewport: { width: 375, height: 812 } });
    p.setDefaultTimeout(6500);
    const seen = [],
      errors = [];
    p.on("pageerror", (e) => errors.push(e.name));
    await p.route("**/*", (route) => {
      const req = route.request(),
        u = new URL(req.url());
      if (u.origin !== "https://app.invalid") return route.abort();
      if (u.pathname === "/")
        return route.fulfill({
          body: clean,
          contentType: "text/html; charset=utf-8",
        });
      if (["/skidmatch21.css", "/skidmatch21.mjs"].includes(u.pathname))
        return route.fulfill({
          body: read("review21" + u.pathname),
          contentType: u.pathname.endsWith(".css")
            ? "text/css"
            : "text/javascript",
        });
      if (u.pathname === "/integration-api") {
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
        return route.fulfill({ json: payload[action] ?? {} });
      }
      return route.abort();
    });
    await p.goto("https://app.invalid/");
    await p.locator("#loginFixture").click();
    await p.locator("#skidmatchTab").click();
    await p
      .waitForResponse(
        (r) =>
          r.url().endsWith("/integration-api") &&
          r.request().postDataJSON().action === "history",
        { timeout: 4500 },
      )
      .catch(() => {});
    assert.deepEqual(seen, ["open", "registry", "history"]);
    await p.locator("#skidmatchView > button").click();
    await p.locator("#skidmatchLogout").waitFor();
    assert.equal(await p.locator("#skidmatchView").isHidden(), true);
    await p.locator("#skidmatchLogout").click();
    await p.locator("#skidmatchTab").waitFor({ state: "hidden" });
    assert.deepEqual(errors, []);
    console.log(engine.name(), "21 candidate passed");
  } finally {
    await b.close();
  }
}
