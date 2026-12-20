// Run from the Skidmatch checkout after building the lab.
const assert = require("node:assert/strict");
const { chromium } = require(
  require.resolve("playwright", { paths: [process.cwd()] }),
);
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.SYSTEM_CHROMIUM,
  });
  const fs = require("node:fs");
  const directory = fs.mkdtempSync(
    require("node:path").join(require("node:os").tmpdir(), "v20-ui-"),
  );
  const { createHost } = await import(process.cwd() + "/host/server.mjs");
  const project = (k) => ({
    baseUrl: "https://" + k + ".supabase.co",
    publishableKey: "sb_publishable_fake",
    owner: "owner",
  });
  const { server, db } = await createHost({
    skid: project("mockskid"),
    garmin: project("mockgarmin"),
    reference: { date: "2026-02-02" },
    model: {},
    origin: "https://lab.invalid",
    directory,
  });
  try {
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const p = await browser.newPage({ viewport: { width: 375, height: 812 } });
    p.setDefaultTimeout(5000);
    const data = (
      await import(process.cwd() + "/host/synthetic.mjs")
    ).synthetic("owner");
    data.test_courses[0].name = "Banförslag";
    await p.route("https://*.supabase.co/**", async (route) => {
      const id = "owner",
        user = { id, aud: "authenticated", role: "authenticated" };
      const json = route.request().url().includes("token?")
        ? {
            user,
            access_token: "a.b.c",
            refresh_token: "fake",
            expires_in: 3600,
            token_type: "bearer",
          }
        : user;
      await route.fulfill({
        json,
        headers: { "access-control-allow-origin": "*" },
      });
    });
    await p.route("**/api", async (route) => {
      let { action } = route.request().postDataJSON();
      const runs = Array.from({ length: 15 }, (_, i) => ({
        run: i + 1,
        abM: 60,
        bcM: 60,
        abS: 8,
        bcS: 10,
        acS: 18,
        gpsErrorM: 2,
        entryMps: 8,
        profile: [],
      }));
      let json =
        {
          open: { id: "session" },
          registry: data,
          history: [],
          search: {
            candidates: [
              {
                courseId: data.test_courses[0].id,
                activityId: "99",
                proposal: [1, 2, 3].map((lat) => ({ lat, lon: 2 })),
                assignmentIds: runs.map(
                  (r) =>
                    data.ski_pairs[
                      r.run <= 4 ? 0 : r.run <= 7 ? 1 : r.run <= 11 ? 2 : 3
                    ].id,
                ),
                runs,
              },
            ],
          },
          save: { status: "saved" },
        }[action] || {};
      await route.fulfill({ json });
    });
    await p.goto("http://127.0.0.1:" + server.address().port + "/v192.html");
    await p.waitForSelector("input");
    for (const e of await p.locator("input").all())
      await e.fill("test@example.invalid");
    await p.getByText("Logga in på båda kontona").click();
    await p.getByText("Hitta glidtester").click();
    await p.getByText("Deltider och GPS-avvikelse").click();
    assert.equal(
      await p.evaluate(() => document.documentElement.scrollWidth),
      375,
    );
    assert.equal(
      await p.evaluate(
        () =>
          Array.from(document.querySelectorAll("label")).filter(
            (l) =>
              l.textContent.startsWith("Åk ") &&
              l.querySelector("select")?.value,
          ).length,
      ),
      15,
    );
    await p
      .getByText(/Jag godkänner/)
      .locator("input")
      .check();
    await p.getByText("Godkänn och spara").click();
    await p.getByText("Sparat", { exact: true }).waitFor();
    console.log("saved UI");
  } finally {
    await browser.close();
    server.close();
    await db.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
})();
