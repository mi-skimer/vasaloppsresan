import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
const skid = resolve(process.argv[2] ?? "../skidmatch");
const { chromium, webkit } = createRequire(skid + "/scripts/mobile192.mjs")(
  "playwright",
);
for (const engine of process.env.SYSTEM_CHROMIUM
  ? [chromium]
  : [chromium, webkit]) {
  const browser = await engine.launch(
    process.env.SYSTEM_CHROMIUM
      ? { executablePath: process.env.SYSTEM_CHROMIUM }
      : {},
  );
  try {
    const page = await browser.newPage({
      viewport: { width: 375, height: 812 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(4000);
    await page.route("**/*", (r) => {
      const u = new URL(r.request().url());
      if (
        u.origin !== "https://app.invalid" ||
        !["/index.html", "/glidtest.html", "/lab.css"].includes(u.pathname)
      )
        return r.abort();
      return r.fulfill({
        body: readFileSync(skid + "/preview/integration201" + u.pathname),
        contentType: u.pathname.endsWith(".css")
          ? "text/css"
          : "text/html; charset=utf-8",
      });
    });
    await page.goto("https://app.invalid/index.html");
    const tab = page.locator("#skidmatchTab");
    const click = (name) =>
      page.getByRole("button", { name, exact: true }).click();
    assert.ok(await tab.isHidden());
    await click("Nekad");
    await page.getByText(/Ditt konto har inte tillgång/).waitFor();
    assert.ok(await tab.isHidden());
    await click("Konto A");
    await tab.click();
    const child = page.frameLocator("#skidmatchView iframe");
    await child.getByText("Starta syntetiskt test").click();
    await child.getByRole("button", { name: "Historik", exact: true }).click();
    await child.getByText("Inga tester").waitFor();
    await child.getByRole("button", { name: "Inför loppet" }).click();
    assert.equal(await child.getByLabel("Latitud").inputValue(), "61.005");
    assert.equal(
      await child.getByLabel("Tävlingsstil").inputValue(),
      "classic",
    );
    await child.getByRole("button", { name: "Glidtest", exact: true }).click();
    await child.getByText("Hitta glidtester").click();
    await child.getByText("Granska före lagring").waitFor();
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.locator("#trainingTab").click();
    assert.equal(await page.locator("iframe").count(), 0);
    await tab.click();
    await child.getByText("Starta syntetiskt test").waitFor();
    await click("Konto B");
    await page.waitForFunction(
      () =>
        !document.querySelector("iframe") &&
        document.querySelector("#accountEmail").textContent ===
          "B@example.invalid",
    );
    await tab.click();
    await child.getByText("Starta syntetiskt test").waitFor();
    await click("Avsluta konto");
    await tab.waitFor({ state: "hidden" });
    assert.equal(await page.locator("iframe").count(), 0);
    assert.deepEqual(errors, []);
    console.log(engine.name(), "21.0 main navigation passed");
  } finally {
    await browser.close();
  }
}
