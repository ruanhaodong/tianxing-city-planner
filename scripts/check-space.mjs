import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_BIN || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1440, height: 910 },
  });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message.slice(0, 140));
  });
  page.on("console", (e) => {
    if (e.type() === "error") console.error(e.text().slice(0, 150));
  });
  await page.goto(pathToFileURL("dist/城舆.html").href);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const shot = async (name) => {
    await page.waitForTimeout(420);
    await page.screenshot({ path: "dist/" + name + ".png" });
    console.log(name);
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  };
  await click("空间设计");
  await shot("bridge");
  await page.locator("canvas").waitFor();
  await click("剖面");
  await shot("cross");
  await click("三维");
  await click("城墙塔楼");
  await shot("gate");
  await page.getByLabel("平台高度").fill("12");
  await page.getByText("67 级", { exact: false }).waitFor();
  await page.getByLabel(/连接地面/).uncheck();
  await page.getByText("独立", { exact: true }).waitFor();
  await page.getByLabel(/连接地面/).check();
  await click("切片");
  await page.locator(".level3").nth(4).click();
  await shot("slice");
  await click("俯视");
  await click("侧立面");
  await click("正立面");
  await click("廊桥");
  await page.getByLabel("平台高度").fill("4");
  await click("剖面");
  await page.locator(".bad").waitFor();
  await shot("blocked");
  const dl = page.waitForEvent("download");
  await click("导出 SVG");
  await (await dl).saveAs("dist/space-test.svg");
  await click("城墙塔楼");
  await page
    .locator(".studio input[type=file]")
    .setInputFiles("dist/space-test.svg");
  await page.locator(".bad").waitFor();
  await click("城墙塔楼");
  await click("三维");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot("space-phone");
  await click("← 区域规划");
  await page.locator("g[data-core]").first().waitFor();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
