import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN || undefined,
});
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1440, height: 920 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.setDefaultTimeout(7000);
  await page.goto(pathToFileURL("dist/城舆.html").href);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const settle = () => page.locator(".message").waitFor({ state: "hidden" });
  const capture = async (name) => {
    await page.screenshot({ path: "dist/" + name + ".png" });
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  };
  await page.locator("g[data-core]").first().waitFor();
  await capture("region");
  const first = await page.locator(".coords").innerText();
  await click("对照无过境交通");
  await settle();
  assert.notEqual(await page.locator(".coords").innerText(), first);
  await capture("without");
  await click("切回对照方案");
  await settle();
  assert.equal(await page.locator(".coords").innerText(), first);
  await click("区域交通");
  await capture("corridors");
  await click("自然地形");
  assert.equal(await page.locator("g[data-core]").count(), 0);
  await page.getByLabel("空间分析").selectOption("fitness");
  await capture("fitness");
  const save = page.waitForEvent("download");
  await click("导出 SVG ↗");
  await (await save).saveAs("dist/test-region.svg");
  await click("仅南北通行");
  await settle();
  await page.locator("input[type=file]").setInputFiles("dist/test-region.svg");
  await settle();
  await page
    .locator(".tiles .chosen")
    .filter({ hasText: "双向通行" })
    .waitFor();
  await click("区域总图");
  await click("在图上指定首选点");
  await page.locator('g[data-core="1"] text').click();
  await settle();
  await click("解除首选点锁定");
  await settle();
  await page.setViewportSize({ width: 390, height: 844 });
  await capture("region-phone");
  assert.deepEqual(errors, []);
  console.log("区域规划离线测试通过");
} finally {
  await browser.close();
}
