import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import { origin } from "./interaction-fixtures.mjs";

const root = resolve(import.meta.dirname, "../build/client");
const shell = existsSync(resolve(root, "__spa-fallback.html"))
  ? "/__spa-fallback.html"
  : "/index.html";

export async function checkDemoInteractions(browser, output) {
  mkdirSync(output, { recursive: true });
  const errors = [];
  const context = await browser.newContext({
    locale: "en-US",
    serviceWorkers: "block",
    viewport: { width: 1320, height: 850 },
  });
  try {
    await context.route("**/*", (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (
        request.method() === "GET" &&
        url.hostname === "cdn.tldraw.com" &&
        /\.(svg|png)$/.test(url.pathname)
      )
        return route.fulfill({
          path: resolve(root, "favicon-32.png"),
          headers: { "access-control-allow-origin": "*" },
        });
      if (request.method() !== "GET" || url.origin !== origin || url.pathname.startsWith("/api/")) {
        errors.push(`${request.method()} ${url.hostname}${url.pathname}`);
        return route.abort();
      }
      const path = resolve(root, `.${request.isNavigationRequest() ? shell : url.pathname}`);
      if (!path.startsWith(root + sep) || !existsSync(path)) return route.fulfill({ status: 404 });
      return route.fulfill({ path });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => errors.push(e.message));
    const button = (name) => page.getByRole("button", { name, exact: true });
    const link = (name) => page.getByRole("link", { name, exact: true });
    async function reloadDraft() {
      await page.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      await page.locator('.demo-actions [aria-busy="false"]').waitFor();
      await page.reload();
    }
    const saveDownload = async (control) => {
      const [download] = await Promise.all([page.waitForEvent("download"), control.click()]);
      const path = resolve(output, download.suggestedFilename());
      await download.saveAs(path);
      const bytes = readFileSync(path);
      assert.ok(bytes.length > 50000);
      return bytes;
    };
    await page.goto(`${origin}/demo`);
    const title = page.locator(".tl-shape").filter({ hasText: "Orbit" }).first();
    await title.waitFor();
    await page.screenshot({ path: resolve(output, "demo-design.png") });
    const bounds = await title.boundingBox();
    await page.mouse.click(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.getByLabel("Poster text").fill("Aurora");
    await button("orange").click();
    await reloadDraft();
    await page.locator(".tl-shape").filter({ hasText: "Aurora" }).first().waitFor();

    const png = await saveDownload(button("Export PNG"));
    assert.equal(png.readUInt32BE(16), 1600);
    assert.equal(png.readUInt32BE(20), 1000);
    const titlePixels = await page.evaluate(async (base64) => {
      const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 80;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, -60, -215);
      bitmap.close();
      const pixels = ctx.getImageData(0, 0, 600, 80).data;
      let orange = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i] > 175 && pixels[i + 1] < 165 && pixels[i + 2] < 75) orange++;
      return orange;
    }, png.toString("base64"));
    assert.ok(
      titlePixels > 2000,
      "Changed title must be visible in the middle of the exported line",
    );
    await button("Add text").click();
    await button("Delete").click();
    await page.locator('input[type="file"]').setInputFiles(resolve(root, "favicon-32.png"));
    await button("Bring to front").waitFor();
    await button("Reset sample").click();
    await button("Reset").click();
    await title.waitFor();
    await link("Video").click();
    const caption = page.getByRole("textbox", { name: "Caption 1" });
    await caption.waitFor();
    await page.locator(".react-flow__edge").first().waitFor();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".demo-node video")].filter((el) => el.readyState >= 2)
          .length === 2,
    );
    await page.screenshot({ path: resolve(output, "demo-video.png") });
    await caption.fill("A visitor wrote this.");
    await page
      .locator(".react-flow__handle.source")
      .first()
      .dragTo(page.locator(".react-flow__handle.target").last());
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll(".demo-subtitle")].filter(
          (el) => el.textContent === "A visitor wrote this.",
        ).length === 2,
    );
    await button("Move earlier").click();
    await page.getByRole("slider").first().press("ArrowRight");
    await reloadDraft();
    await caption.waitFor();
    assert.equal(await caption.inputValue(), "A visitor wrote this.");
    assert.match(await page.locator(".demo-strip button").first().innerText(), /Close pass/);
    assert.equal(await page.getByRole("slider").first().inputValue(), "0.1");
    await button("Export film").click();
    const download = page.getByRole("button", { name: /Download (MP4|WEBM)/ });
    await download.waitFor({ timeout: 60000 });
    await saveDownload(download);
    await page
      .locator('input[accept="video/*"]')
      .setInputFiles(resolve(root, "playground/orbit-1.mp4"));
    await page.getByRole("button", { name: /orbit-1.mp4/ }).waitFor();
    await page
      .locator('input[accept="audio/*"]')
      .setInputFiles(resolve(root, "audio/soft-pulse.mp3"));
    await button("Remove voiceover").waitFor();
    await reloadDraft();
    await page.getByRole("button", { name: /orbit-1.mp4/ }).click();
    await button("Remove voiceover").click();
    await button("Remove clip").click();
    await button("Reset sample").click();
    await button("Reset").click();
    assert.equal(await caption.inputValue(), "Beyond the last light.");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() =>
      [...document.querySelectorAll(".demo-node")].every(
        (el) => el.getBoundingClientRect().right <= innerWidth,
      ),
    );
    await link("Design").click();
    await title.waitFor();
    assert.ok((await title.boundingBox()).x >= 0);
    await page.addInitScript(() => {
      Object.defineProperty(window, "indexedDB", {
        get() {
          throw new Error("Storage blocked");
        },
      });
      Object.defineProperty(navigator, "languages", { value: ["zh-CN"] });
    });
    await page.goto(`${origin}/demo/video`);
    await page.getByText("仅当前标签页").waitFor({ state: "attached" });
    await page.getByLabel("字幕 1").fill("测试字幕");
    await link("设计").click();
    await button("添加文字").waitFor();
    await link("视频").click();
    assert.equal(await page.getByLabel("字幕 1").inputValue(), "测试字幕");
    assert.deepEqual([...new Set(errors)], []);
    console.log("Anonymous design and video demo interactions passed");
  } finally {
    await context.close();
  }
}
