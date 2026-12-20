import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const skid = resolve(process.argv[2] ?? "../skidmatch");
const { chromium, webkit } = createRequire(skid + "/scripts/mobile192.mjs")(
  "playwright",
);
const { createHost } = await import(skid + "/host/server.mjs");
const { synthetic } = await import(skid + "/host/synthetic.mjs");
for (const engine of process.env.SYSTEM_CHROMIUM
  ? [chromium]
  : [chromium, webkit]) {
  const project = (name) => ({
    baseUrl: "https://" + name + ".supabase.co",
    publishableKey: "sb_publishable_fake",
    owner: crypto.randomUUID(),
  });
  const directory = mkdtempSync(resolve(tmpdir(), "shared-ui-"));
  const config = {
    shared: true,
    skid: project("mockskid"),
    garmin: project("mockgarmin"),
    directory,
    model: {},
    origin: "https://lab.invalid",
    reference: { date: "2026-02-02" },
  };
  const data = synthetic(config.skid.owner);
  const network = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = new URL(url),
      isSkid = u.origin === config.skid.baseUrl;
    assert.ok(isSkid || u.origin === config.garmin.baseUrl);
    assert.equal(
      init.headers.authorization,
      isSkid ? "Bearer s.b.c" : "Bearer v.b.c",
    );
    if (u.pathname === "/auth/v1/user")
      return Response.json({
        id: isSkid ? config.skid.owner : config.garmin.owner,
      });
    if (u.pathname.endsWith("/vasalopp_has_access")) return Response.json(true);
    return Response.json(data[u.pathname.split("/").pop()]);
  };
  const { server, db } = await createHost(config);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = "http://127.0.0.1:" + server.address().port;
  const browser = await engine.launch({
    executablePath: process.env.SYSTEM_CHROMIUM,
  });
  try {
    const p = await browser.newPage({ viewport: { width: 375, height: 812 } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(7500);
    let skidLogins = 0;
    await p.route("https://*.supabase.co/**", async (route) => {
      const req = route.request(),
        u = new URL(req.url()),
        isSkid = u.origin === config.skid.baseUrl;
      const user = {
        id: isSkid ? config.skid.owner : config.garmin.owner,
        aud: "authenticated",
        role: "authenticated",
      };
      let json = user;
      if (u.pathname.endsWith("/token")) {
        if (isSkid) skidLogins++;
        json = {
          user,
          access_token: isSkid ? "s.b.c" : "v.b.c",
          refresh_token: "fixture",
          expires_in: 3600,
          token_type: "bearer",
        };
      }
      if (u.pathname.endsWith("/vasalopp_workouts"))
        json = [
          {
            user_id: user.id,
            name: "Testpass",
            week: 3,
            season: 2026,
            planned_minutes: 40,
          },
        ];
      await route.fulfill({
        json,
        headers: {
          "access-control-allow-origin": "*",
          "access-control-allow-headers": "*",
          "access-control-allow-methods": "POST,GET,OPTIONS",
        },
      });
    });
    await p.route("**/api", async (route) => {
      const req = route.request(),
        headers = req.headers();
      const response = await network(base + "/api", {
        method: "POST",
        headers: {
          ...Object.fromEntries(
            Object.entries(headers).filter(([k]) => k.startsWith("x-")),
          ),
          "content-type": "application/json",
          origin: config.origin,
        },
        body: req.postData(),
      });
      await route.fulfill({
        status: response.status,
        json: await response.json(),
      });
    });
    const button = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    async function login(name) {
      await p.locator("input[type=email]").fill("fixture@example.invalid");
      await p.locator("input[type=password]").fill("fixture");
      await button(name);
    }
    await p.goto(base + "/vasaloppsresan.html");
    await login("Logga in");
    await login("Verifiera och koppla Skidmatch");
    await p.getByText("Hitta glidtester").waitFor();
    await button("Träning");
    await p.getByText(/Testpass/).waitFor();
    await button("Skidmatch");
    await button("Historik");
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      375,
    );
    await button("Logga ut");
    await p.getByText("Starta om").waitFor();
    assert.equal(await p.locator("main").count(), 0);
    await p.reload();
    await login("Logga in");
    await p.getByText("Hitta glidtester").waitFor();
    assert.equal(skidLogins, 1);
    assert.equal(await p.evaluate(() => localStorage.length), 0);
    await button("Konto");
    p.once("dialog", (d) => d.accept());
    await button("Ta bort koppling");
    await p.getByText("Starta om").waitFor();
    await p.reload();
    await login("Logga in");
    await p.getByText("Verifiera och koppla Skidmatch").waitFor();
    assert.deepEqual(errors, []);
    console.log(engine.name(), "shared 20.2 passed");
  } finally {
    globalThis.fetch = network;
    await browser.close();
    server.close();
    await db.close();
    rmSync(directory, { recursive: true, force: true });
  }
}
