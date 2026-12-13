import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN || undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1250, height: 855 },
    offline: true,
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(6500);
  await page.goto(pathToFileURL("dist/城舆.html").href + "#classic");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const svg = page.locator("svg");
  await svg.waitFor();
  for (const [name, k] of [
    ["山麓古镇", "organic"],
    ["天星环岛", "island"],
    ["双岸水城", "river"],
    ["中轴坊城", "axis"],
  ]) {
    await click(name);
    console.log(
      k,
      await page.locator(".bar").innerText(),
      await page.locator(".audit").innerText(),
    );
    await page.screenshot({ path: "dist/" + k + ".png" });
  }
  const first = page.locator("g[data-house]").first();
  await first.click();
  const z = page.locator(".grid input").nth(2);
  await z.fill("42.25");
  await click("更新位置与朝向");
  assert.equal(await first.getAttribute("data-z"), "42.25");
  const wait = page.waitForEvent("download");
  await click("导出 SVG ↗");
  const download = await wait;
  await download.saveAs("dist/qa.svg");
  await click("查看所属街区");
  const count = await page.locator("g[data-house]").count();
  await click("园林");
  assert.ok((await page.locator("g[data-house]").count()) < count);
  await click("天星环岛");
  await page.locator("input[type=file]").setInputFiles("dist/qa.svg");
  await page.waitForSelector('g[data-z="42.25"]');
  await page.getByText("跨城寻路").click();
  await page.getByText("到城门距离").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await click("双岸水城");
  await page.screenshot({ path: "dist/mobile.png", fullPage: true });
  assert.equal(
    await page.evaluate(() => document.body.scrollWidth <= window.innerWidth),
    true,
  );
  assert.deepEqual(errors, []);
  console.log("Offline editor OK");
} finally {
  await browser.close();
}
