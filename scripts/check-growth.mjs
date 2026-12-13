import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1376, height: 940 },
    offline: true,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.setDefaultTimeout(12000);
  await page.goto(pathToFileURL("dist/城舆.html").href + "#growth");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const wait = async () => {
    await page.locator("g[data-house]").first().waitFor({ state: "attached" });
    await page.locator(".busy").waitFor({ state: "hidden" });
    assert.equal(await page.locator(".notice").count(), 0);
  };
  await wait();
  const save = async (name) => {
    await page.screenshot({ path: "dist/" + name + ".png" });
    console.log(name, await page.locator(".caption").innerText());
  };
  await save("town");
  for (const [i, name] of [
    "village",
    "streets",
    "walls",
    "expansion",
  ].entries()) {
    await page.locator(".ages button").nth(i).click();
    await page.locator(".sheet").screenshot({ path: "dist/" + name + ".png" });
  }
  await click("守望");
  await save("viewshed");
  await click("生计");
  await save("cargo");
  await click("城郭");
  for (const [name, f] of [
    ["宗族农城", "clan"],
    ["山门道城", "sect"],
    ["关隘驿镇", "pass"],
  ]) {
    await click(name);
    await wait();
    await save(f);
  }
  const dl = page.waitForEvent("download");
  await click("导出 SVG ↗");
  await (await dl).saveAs("dist/growth-test.svg");
  await click("漕运商埠");
  await wait();
  await page.locator("input[type=file]").setInputFiles("dist/growth-test.svg");
  await page
    .locator(".types .chosen")
    .filter({ hasText: "关隘驿镇" })
    .waitFor();
  await wait();
  await page.setViewportSize({ width: 390, height: 844 });
  await save("phone");
  assert.equal(
    await page.evaluate(() => document.body.scrollWidth <= window.innerWidth),
    true,
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
const compare = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN || undefined,
});
try {
  const page = await compare.newPage({
    offline: true,
    viewport: { width: 1120, height: 1050 },
  });
  await page.goto(pathToFileURL("examples/growth/一地四城.html").href);
  for (const name of ["立埠", "成街", "筑城", "外拓"]) {
    await page.getByRole("button", { name }).click();
    await page.waitForFunction(
      () =>
        document.images.length === 4 &&
        Array.from(document.images).every(
          (i) => i.complete && i.naturalWidth > 0,
        ),
      null,
      { timeout: 6000 },
    );
  }
  await page.screenshot({ path: "dist/compare.png", fullPage: true });
} finally {
  await compare.close();
}
