import { strict as assert } from "node:assert";
import { once } from "node:events";
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { extname, resolve, sep } from "node:path";
import { checkTabs } from "./check-tabs.mjs";

const { chromium } = createRequire(new URL("../apps/web/package.json", import.meta.url))(
  "playwright-core",
);
const root = resolve(import.meta.dirname, "../dist/guest");
assert.ok(existsSync(resolve(root, "editor.html")), "Build the demo first");
const chrome = [
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((path) => existsSync(path));
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".mp4": "video/mp4",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".woff2": "font/woff2",
  ".webp": "image/webp",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
};
const errors = new Set();
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  if (!["GET", "HEAD"].includes(req.method) || /^\/(api|guest|local-media)\//.test(pathname)) {
    errors.add(`Unintercepted ${req.method} ${pathname}`);
    res.writeHead(403).end();
    return;
  }
  const file = resolve(
    root,
    ["/", "/design", "/video"].includes(pathname) ? "index.html" : `.${pathname}`,
  );
  if (!file.startsWith(root + sep) || !existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader("Content-Type", mime[extname(file)] || "application/octet-stream");
  res.end(readFileSync(file));
});
const browser = await chromium.launch({ executablePath: chrome });
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = `http://127.0.0.1:${server.address().port}`;
async function visit(route, width = 1440, locale = "en-US") {
  const context = await browser.newContext({ viewport: { width, height: 900 }, locale });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin) return route.continue();
    if (request.method() === "GET" && !url.search) {
      if (url.hostname === "cdn.tldraw.com") {
        if (url.pathname.endsWith(".json")) return route.fulfill({ json: {} });
        if (url.pathname.endsWith(".svg"))
          return route.fulfill({
            body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
            contentType: "image/svg+xml",
          });
        if (url.pathname.endsWith(".png"))
          return route.fulfill({ path: `${root}/assets/logo.webp` });
      }
      if (url.hostname === "img.berryon.ai") {
        if (url.pathname.endsWith(".woff2"))
          return route.fulfill({ path: `${root}/node-flow/fonts/inter-latin.woff2` });
        if (url.pathname.endsWith(".webp"))
          return route.fulfill({ path: `${root}/assets/logo.webp` });
      }
    }
    errors.add(`Unexpected external ${request.method()} ${url.hostname}${url.pathname}`);
    await route.abort();
  });
  await context.routeWebSocket("**/*", (socket) => {
    errors.add("Unexpected websocket connection");
    return socket.close();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.add(e.message));
  page.on("response", (res) => {
    const path = new URL(res.url()).pathname;
    if (path === "/api/ai-images/generate" && res.status() === 403 && res.fromServiceWorker())
      return;
    if (res.status() >= 400 && /^\/(api|guest|local-media)\//.test(path))
      errors.add(`${res.status()} ${path}`);
  });
  await page.goto(origin + route);
  return page;
}
const frame = (page) => page.frameLocator("iframe");
const button = (page, name) => frame(page).getByRole("button", { name, exact: true });
const shape = (page, name) => frame(page).locator(".tl-shape").filter({ hasText: name });
function save(page, value) {
  return page.waitForResponse(
    (response) =>
      response.request().method() === "PATCH" &&
      response.url().startsWith(`${origin}/api/projects/`) &&
      response.request().postData()?.includes(value) &&
      response.fromServiceWorker() &&
      response.ok(),
  );
}
async function reset(page) {
  await page.locator("#reset").click();
  await Promise.all([
    page.waitForEvent("domcontentloaded"),
    page.locator("dialog button[value=reset]").click(),
  ]);
}
async function download(page, link) {
  const [item] = await Promise.all([page.waitForEvent("download"), link.click()]);
  return readFileSync(await item.path());
}

async function guestOnly(page) {
  const warning = page.getByRole("dialog");
  await button(page, "BYOK / API Keys").click();
  await warning.getByText("Local editing only").waitFor();
  assert.equal(await frame(page).getByRole("dialog").count(), 0);
  await warning.getByRole("button", { name: "Got it" }).click();
  const [response, denial] = await Promise.all([
    page.waitForResponse((res) => res.url() === `${origin}/api/ai-images/generate`),
    frame(page)
      .locator("body")
      .evaluate(async () => {
        const result = await fetch("/api/ai-images/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        return result.json();
      }),
  ]);
  assert.ok(response.fromServiceWorker());
  assert.equal(response.status(), 403);
  assert.equal(denial.error.code, "DEMO_ONLY");
  await warning.getByText("Local editing only").waitFor();
  await warning.getByRole("button", { name: "Got it" }).click();
  console.log("API key settings and generation blocked locally");
}
async function design(page) {
  const title = shape(page, /^Sola$/);
  await title.waitFor();
  await guestOnly(page);
  await title.dblclick({ force: true, position: { x: 55, y: 50 } });
  await frame(page).locator(".ProseMirror-focused").waitFor();
  const saved = save(page, "Solara");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Solara");
  await page.keyboard.press("Escape");
  await saved;
  await page.reload();
  const changed = shape(page, /^Solara$/);
  await changed.waitFor();
  const isolated = await visit("/design", 390, "zh-CN");
  const mobileTitle = shape(isolated, /^Sola$/);
  await mobileTitle.waitFor();
  await mobileTitle.dblclick({ position: { x: 16, y: 16 } });
  await frame(isolated).locator(".ProseMirror-focused").waitFor();
  assert.equal(await shape(isolated, /^Solara$/).count(), 0);
  await isolated.context().close();
  await changed.click({ force: true, position: { x: 55, y: 50 } });
  await page.keyboard.press("ControlOrMeta+a");
  await button(page, "Layers").click();
  await frame(page)
    .getByTestId("layer-export-controls")
    .getByRole("button", { name: "Export", exact: true })
    .click();
  const png = await download(page, button(page, "Download"));
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
  assert.equal(png.readUInt32BE(16), 1600);
  assert.equal(png.readUInt32BE(20), 1000);
  console.log("Poster edited, reloaded and isolated. Exported PNG bytes", png.length);
  await reset(page);
  await title.waitFor();
  await page.locator("select").selectOption("coffee");
  await shape(page, /^Marea$/).waitFor();
}
async function exportFilm(page) {
  await button(page, "Export film").click();
  const link = frame(page).locator("[data-timeline-result] a[download]");
  const failure = frame(page).locator("[data-timeline-error]");
  await link.or(failure).waitFor({ timeout: 90000 });
  if (await failure.isVisible()) throw Error(await failure.innerText());
  const name = await link.getAttribute("download");
  assert.match(name, /\.(mp4|webm)$/);
  const format = name.split(".").pop();
  const { width, height, duration } = await link.evaluate(async (a) => {
    const video = document.createElement("video");
    video.muted = true;
    video.playbackRate = 2;
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("Playback timed out")), 20000);
        video.onended = () => {
          clearTimeout(timer);
          resolve();
        };
        video.onerror = () => {
          clearTimeout(timer);
          reject(Error("Exported video cannot be decoded"));
        };
        video.src = a.href;
        video.play().catch(reject);
      });
      return { width: video.videoWidth, height: video.videoHeight, duration: video.currentTime };
    } finally {
      video.pause();
      video.removeAttribute("src");
      video.load();
    }
  });
  assert.equal(width, 1280);
  assert.equal(height, 720);
  const bytes = await download(page, link);
  console.log("Decoded film", { format, width, height, duration, bytes: bytes.length });
  if (format === "mp4") {
    assert.equal(bytes.toString("ascii", 4, 8), "ftyp");
    assert.ok(Math.abs(duration - 6) < 0.2);
  } else {
    assert.equal(bytes.subarray(0, 4).toString("hex"), "1a45dfa3");
    assert.ok(duration >= 5.5 && duration <= 7.5);
  }
  return format;
}
async function video(page) {
  await page.locator("#flow").click();
  await button(page, "Export").click();
  const caption = frame(page).getByLabel("Shot caption", { exact: false }).first();
  assert.equal(await caption.inputValue(), "Beyond the last light.");
  const text = "A new horizon";
  await Promise.all([save(page, text), caption.fill(text)]);
  await page.reload();
  await button(page, "Export").click();
  assert.equal(await caption.inputValue(), text);
  const codecs = await frame(page)
    .locator("body")
    .evaluate(async () => {
      const aac = await window.AudioEncoder?.isConfigSupported({
        codec: "mp4a.40.2",
        sampleRate: 48000,
        numberOfChannels: 2,
        bitrate: 192000,
      });
      const avc = await window.VideoEncoder?.isConfigSupported({
        codec: "avc1.64001f",
        width: 1280,
        height: 720,
        bitrate: 2500000,
        framerate: 30,
        avc: { format: "avc" },
      });
      return { aac: !!aac?.supported, avc: !!avc?.supported };
    });
  console.log("Browser encoder support", codecs);
  const format = await exportFilm(page);
  if (codecs.aac && codecs.avc) assert.equal(format, "mp4");
  if (format === "mp4") {
    await frame(page)
      .locator("body")
      .evaluate(() => {
        const check = AudioEncoder.isConfigSupported.bind(AudioEncoder);
        AudioEncoder.isConfigSupported = async (config) =>
          config.codec === "mp4a.40.2" ? { config, supported: false } : check(config);
      });
    assert.equal(await exportFilm(page), "webm");
  }
  await reset(page);
  await button(page, "Export").click();
  assert.equal(await caption.inputValue(), "Beyond the last light.");
  await page.locator("select").selectOption("campaign");
  await frame(page)
    .getByText(/03\s*\/\s*Product reveal/)
    .first()
    .waitFor();
  const input = frame(page).locator('input[type=file][accept="image/*,video/*,audio/*"]');
  await Promise.all([
    save(page, "/local-media/"),
    input.setInputFiles(`${root}/examples/media/coffee.webp`),
  ]);
  await page.reload();
  const image = frame(page).locator('img[src*="/local-media/"]').first();
  await image.waitFor();
  assert.equal(
    await image.evaluate(async (el) => {
      await el.decode();
      return el.naturalWidth;
    }),
    1600,
  );
  const reused = await image.evaluate(async (el) => {
    const call = async (name, body) => {
      const result = await fetch(`/api/assets/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!result.ok) throw Error(name);
      return (await result.json()).data;
    };
    const { items } = await call("list", { type: "image" });
    const asset = items.find((item) => item.r2Url === el.src);
    const copy = await call("copy-to-canvas", {
      assetId: asset.id,
      projectId: location.pathname.split("/").pop(),
    });
    const { deleted } = await call("delete", { assetIds: [asset.id] });
    return deleted === 1 && copy.r2Url === el.src && (await fetch(copy.r2Url)).ok;
  });
  assert.equal(reused, true);
  console.log("Local media restored, copied and retained after library removal");
}
try {
  const page = await visit("/design");
  await design(page);
  await video(page);
  await checkTabs(browser, origin);
  assert.deepEqual([...errors], []);
  console.log("Four demo projects passed without contacting external services");
} finally {
  await browser.close();
  server.close();
}
