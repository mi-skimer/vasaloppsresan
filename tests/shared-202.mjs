import { execFileSync } from "node:child_process";
import { createServer } from "node:https";
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
const skid = resolve(process.argv[2] ?? "../skidmatch");
const { chromium, webkit } = createRequire(skid + "/scripts/mobile192.mjs")(
  "playwright",
);
const { fixtureBridge } = await import(skid + "/host/fixture-bridge.mjs");
const { createHost } = await import(skid + "/host/server.mjs");
const { synthetic, track } = await import(skid + "/host/synthetic.mjs");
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
    model: { rho: 1.25, cdaM2: 0.4 },
    equipmentKg: 4,
    origin: "https://lab.invalid",
    reference: { date: "2026-02-02" },
  };
  const data = synthetic(config.skid.owner);
  data.athletes[0].body_weight_kg = 76;
  let available = true;
  let logouts = 0,
    rotations = 0,
    revoked = false,
    offline = false,
    denied = false;
  const network = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = new URL(url),
      isSkid = u.origin === config.skid.baseUrl;
    if (u.hostname.endsWith("open-meteo.com"))
      return new Response(null, { status: 503 });
    assert.ok(isSkid || u.origin === config.garmin.baseUrl);
    if (offline) throw Error();
    if (u.pathname.endsWith("/token")) {
      rotations++;
      if (revoked) return new Response(null, { status: 400 });
      return Response.json({
        user: { id: config.garmin.owner },
        refresh_token: "fixture" + rotations,
        access_token: "v.b.c",
        expires_in: 3600,
      });
    }
    if (u.pathname.endsWith("/logout")) {
      logouts++;
      return new Response(null, { status: 204 });
    }
    if (u.pathname.endsWith("/vasalopp_workouts"))
      return Response.json([
        {
          user_id: config.garmin.owner,
          name: "Testpass",
          week: 3,
          season: 2026,
          planned_minutes: 40,
        },
      ]);
    assert.equal(
      init.headers.authorization,
      isSkid ? "Bearer s.b.c" : "Bearer v.b.c",
    );
    if (u.pathname.endsWith("/skidmatch-gps-v213"))
      return available
        ? fixtureBridge(url, init)
        : new Response(null, { status: 404 });
    if (u.pathname.endsWith("/skidmatch-reference-preview"))
      return Response.json({
        status: "preview",
        activityId: "903",
        abc: { runs: [] },
      });
    if (u.pathname.endsWith("/garmin-check")) {
      assert.deepEqual(JSON.parse(init.body), { start: 0, limit: 100 });
      return Response.json({
        connected: true,
        invalid: 0,
        rawCount: 2,
        activities: [
          {
            date: "2026-12-20",
            type: "cross_country_skiing",
            id: "903",
            startLocal: "2026-12-20T11:00:00",
          },
          {
            date: "2026-12-19",
            type: "running",
            id: "904",
            startLocal: "2026-12-19T10:00:00",
          },
        ],
      });
    }
    if (u.pathname === "/auth/v1/user")
      return Response.json({
        id: isSkid ? config.skid.owner : config.garmin.owner,
      });
    if (u.pathname.endsWith("/vasalopp_has_access"))
      return Response.json(!denied);
    return Response.json(data[u.pathname.split("/").pop()]);
  };
  let server, db;
  const secure = mkdtempSync(resolve(tmpdir(), "secure-fixture-"));
  config.sessionDisk = {
    key: resolve(secure, "key"),
    path: resolve(secure, "state"),
  };
  writeFileSync(config.sessionDisk.key, randomBytes(32), { mode: 0o600 });
  const key = resolve(directory, "tls.key"),
    cert = resolve(directory, "tls.crt");
  execFileSync(
    "openssl",
    [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-subj",
      "/CN=localhost",
      "-days",
      "1",
      "-keyout",
      key,
      "-out",
      cert,
    ],
    { stdio: "ignore" },
  );
  const tls = createServer(
    { key: readFileSync(key), cert: readFileSync(cert) },
    (req, res) => server.emit("request", req, res),
  );
  await new Promise((r) => tls.listen(0, "127.0.0.1", r));
  const base = (config.origin = "https://127.0.0.1:" + tls.address().port);
  ({ server, db } = await createHost(config));
  async function restart() {
    server.close();
    await db.close();
    ({ server, db } = await createHost(config));
  }
  const browser = await engine.launch({
    executablePath: process.env.SYSTEM_CHROMIUM,
  });
  try {
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      timezoneId: "Europe/Stockholm",
      hasTouch: true,
      viewport: { width: 375, height: 812 },
    });
    const p = await context.newPage();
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
    const day = p.getByLabel("Sökdatum");
    assert.equal(
      await day.inputValue(),
      await p.evaluate(() => new Date().toLocaleDateString("sv-SE")),
    );
    assert.equal(await day.isEnabled(), true);
    await day.fill("2026-12-19");
    await button("Hitta glidtester");
    await p.getByText(/Inga längdskidaktiviteter/).waitFor();
    await day.fill("2026-12-20");
    const request = p.waitForRequest(
      (r) => r.url().endsWith("/api") && r.postDataJSON()?.action === "search",
    );
    await button("Hitta glidtester");
    assert.equal((await request).postDataJSON().date, "2026-12-20");
    await p.getByText(/Automatiskt hämtat från Garmin · 22/).waitFor();
    assert.equal(await p.getByLabel("Originalfil").count(), 0);
    assert.equal(await p.locator("article svg path").count(), 22);
    available = false;
    await button("Hitta glidtester");
    await p.getByText(/Reservimport med GPS/).waitFor();
    await p.getByText(/GPS-tjänsten är inte aktiverad/).waitFor();
    await p.getByLabel("Originalfil").setInputFiles({
      name: "fixture.fit",
      mimeType: "application/octet-stream",
      buffer: Buffer.from(track(3, 22, Date.UTC(2026, 11, 20, 10))),
    });
    await p.getByText("Granska före lagring").waitFor();
    assert.equal(await p.locator("article svg path").count(), 22);
    await button("Idag");
    assert.equal(await p.locator("article svg path").count(), 0);
    const cookie = (await p.context().cookies()).find(
      (c) => c.name === "__Host-skidmatch",
    );
    assert.ok(
      cookie?.httpOnly && cookie.secure && cookie.sameSite === "Strict",
    );
    const encrypted = readFileSync(config.sessionDisk.path);
    assert.ok(
      !encrypted.includes("fixture") && !encrypted.includes(cookie.value),
    );
    await restart();
    await p.reload();
    await p.getByText("Hitta glidtester").waitFor();
    assert.ok(rotations >= 2);
    await p.evaluate(() => {
      window.dispatchEvent(
        new PageTransitionEvent("pagehide", { persisted: true }),
      );
      window.dispatchEvent(
        new PageTransitionEvent("pageshow", { persisted: true }),
      );
    });
    await p.getByText("Hitta glidtester").waitFor();
    offline = true;
    await p.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await p.getByText("Försök igen", { exact: true }).waitFor();
    assert.equal(await p.locator("main:visible").count(), 0);
    offline = false;
    await button("Försök igen");
    await p.getByText("Hitta glidtester").waitFor();
    await button("Träning");
    await p.getByText(/Testpass/).waitFor();
    await button("Skidmatch");
    await button("Historik");
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      375,
    );
    const sibling = await p.context().newPage();
    await sibling.goto(base + "/vasaloppsresan.html");
    await sibling.getByText("Hitta glidtester").waitFor({ timeout: 7500 });
    await p.bringToFront();
    await button("Konto");
    await button("Logga ut");
    await sibling.getByText("Starta om").waitFor({ timeout: 7500 });
    assert.equal(await sibling.locator("main").count(), 0);
    await sibling.close();
    await p.getByText("Starta om").waitFor();
    assert.equal(logouts, 1);
    await restart();
    assert.equal(
      (await p.context().cookies()).some((c) => c.name === "__Host-skidmatch"),
      false,
    );
    assert.equal(await p.locator("main").count(), 0);
    await p.reload();
    await login("Logga in");
    await p.getByText("Hitta glidtester").waitFor();
    assert.equal(skidLogins, 1);
    assert.equal(await p.evaluate(() => localStorage.length), 0);
    await p.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    assert.equal(await p.locator("main:visible").count(), 0);
    await p.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await p.getByText("Hitta glidtester").waitFor();
    revoked = true;
    await p.evaluate(() =>
      document.dispatchEvent(new Event("visibilitychange")),
    );
    await p.getByText("Starta om").waitFor();
    assert.equal(await p.locator("main").count(), 0);
    revoked = false;
    await p.reload();
    await login("Logga in");
    available = true;
    await p.getByLabel("Sökdatum").fill("2026-12-20");
    await button("Hitta glidtester");
    await p.getByText(/Automatiskt hämtat från Garmin · 22/).waitFor();
    for (let i = 0; i < 4; i++) {
      await p.getByLabel("Från åk").fill(String(1 + i * 6));
      await p.getByLabel("Till åk").fill(String(Math.min(22, 6 + i * 6)));
      await p
        .getByRole("combobox", { name: "Skidor", exact: true })
        .selectOption({ index: i });
      await button("Tilldela intervall");
    }
    await button("Godkänn och spara");
    await p.getByText("Lägg till observation").click();
    await button("Sugmotstånd");
    await button("Förändrad snö");
    const note = p.getByLabel("Egen observation", { exact: true });
    await note.fill((await note.inputValue()) + "\nTrögare efter sista bytet");
    await button("Spara observation");
    await p.getByText("Observation sparad", { exact: true }).waitFor();
    await restart();
    await p.reload();
    await p.getByText("Ändra observation").click();
    assert.equal(
      await note.inputValue(),
      "Sugmotstånd\nFörändrad snö\nTrögare efter sista bytet",
    );
    assert.equal(await p.locator(".giRow:visible").count(), 4);
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= 375),
    );
    await button("Konto");
    p.once("dialog", (d) => d.accept());
    await button("Ta bort koppling");
    await p.getByText("Starta om").waitFor();
    await p.reload();
    await login("Logga in");
    await p.getByText("Verifiera och koppla Skidmatch").waitFor();
    assert.deepEqual(errors, []);
    console.log(engine.name(), "shared 22.1 passed");
  } finally {
    globalThis.fetch = network;
    await browser.close();
    tls.close();
    server.close();
    await db.close();
    rmSync(secure, { recursive: true, force: true });
    rmSync(directory, { recursive: true, force: true });
  }
}
