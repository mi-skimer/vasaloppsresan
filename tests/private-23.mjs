import { privateServer } from "../scripts/private-23.mjs";
import { once } from "node:events";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const [skid, cert, key] = process.argv.slice(2);
const { chromium, webkit } = createRequire(resolve(skid, "package.json"))(
  "playwright",
);
const server = privateServer(skid, cert, key);
server.listen(4230, "127.0.0.1");
await once(server, "listening");
try {
  const engine = process.env.WEBKIT ? webkit : chromium;
  const browser = await engine.launch({
    executablePath: process.env.SYSTEM_CHROMIUM,
  });
  try {
    for (const allowed of [false, true]) {
      const p = await browser.newPage({
        ignoreHTTPSErrors: true,
        viewport: { width: 375, height: 812 },
      });
      const seen = [],
        bad = [],
        errors = [];
      p.setDefaultTimeout(5000);
      p.on("pageerror", (e) => errors.push(e.name));
      await p.route("**/*", (route) => {
        const r = route.request(),
          u = new URL(r.url());
        if (u.origin === "https://127.0.0.1:4230") return route.continue();
        const headers = {
          "access-control-allow-origin": "https://127.0.0.1:4230",
          "access-control-allow-headers":
            "* , authorization, apikey, x-client-info, content-type, x-supabase-api-version",
          "access-control-allow-methods": "POST,GET",
        };
        if (u.pathname === "/functions/v1/skidmatch-v23") {
          headers["access-control-allow-headers"] =
            "authorization, apikey, content-type";
          if (r.method() !== "OPTIONS") {
            assert.equal(r.headers()["x-client-info"], undefined);
            assert.equal(r.headers().authorization, "Bearer a.b.c");
            assert.equal(r.headers().cookie, undefined);
          }
        }
        if (r.method() === "OPTIONS")
          return route.fulfill({ headers, status: 204 });
        const reply = (json, status = 200) =>
          route.fulfill({ json, headers, status });
        const user = {
          id: "fixture-A",
          email: "owner@example.invalid",
          aud: "authenticated",
        };
        if (u.pathname === "/auth/v1/token")
          return reply({
            access_token: "a.b.c",
            refresh_token: "fixture",
            expires_in: 3600,
            token_type: "bearer",
            user,
          });
        if (u.pathname === "/auth/v1/user") return reply(user);
        if (u.pathname === "/auth/v1/logout") {
          seen.push("logout");
          return reply({});
        }
        if (u.pathname === "/rest/v1/rpc/vasalopp_has_access")
          return reply(true);
        if (u.pathname === "/functions/v1/skidmatch-v23") {
          const action = r.postDataJSON().action;
          seen.push(action);
          if (!allowed) return reply({}, 403);
          if (action === "open")
            return reply({ owner: "fixture-skid", subject: user.id });
          if (action === "registry")
            return reply({
              athletes: [],
              test_courses: [],
              ski_pairs: [],
              ski_models: [],
            });
          if (action === "history") return reply([]);
        }
        bad.push(u.pathname);
        return route.abort();
      });
      await p.goto("https://127.0.0.1:4230/");
      await p.fill("#loginEmail", "owner@example.invalid");
      await p.fill("#loginPassword", "test-fixture");
      await p.locator("#loginForm").evaluate((f) => f.requestSubmit());
      if (allowed) {
        await p.locator("#skidmatchTab").click();
        await p.waitForFunction(
          () => document.querySelector("#skidmatchView").hidden === false,
        );
        for (let i = 0; i < 50 && !seen.includes("history"); i++)
          await p.waitForTimeout(100);
        assert.deepEqual(seen, ["open", "open", "registry", "history"]);
        await p.locator("#skidmatchView > button").click();
        await p.locator("#skidmatchLogout").click();
      }
      for (let i = 0; i < 50 && !seen.includes("logout"); i++)
        await p.waitForTimeout(100);
      assert(seen.includes("logout"));
      await p.locator("#skidmatchTab").waitFor({ state: "hidden" });
      assert.deepEqual(bad, []);
      assert.deepEqual(errors, []);
      assert.equal(await p.evaluate(() => localStorage.length), 0);
      await p.close();
    }
    console.log(
      engine.name(),
      "private pilot owner gate, no V writes, no persistent session and logout passed",
    );
  } finally {
    await browser.close();
  }
} finally {
  server.closeAllConnections();
  server.close();
}
