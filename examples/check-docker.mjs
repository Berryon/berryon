import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { setTimeout as delay } from "node:timers/promises";

const { chromium } = createRequire(new URL("../apps/web/package.json", import.meta.url))(
  "playwright-core",
);
const stack = process.argv[2];
assert(
  /^berryon-examples-[a-z0-9-]+$/.test(stack),
  "Usage: node examples/check-docker.mjs berryon-examples-<disposable-stack>",
);
const api = `${stack}-api-1`;
const address = execFileSync("docker", ["port", `${stack}-web-1`, "8080/tcp"], {
  encoding: "utf8",
}).trim();
assert.match(address, /^127\.0\.0\.1:\d+$/);
const origin = address.replace("127.0.0.1", "http://localhost");
execFileSync(
  "docker",
  [
    "exec",
    api,
    "sh",
    "-c",
    `test "$SELF_HOST_MODE" = true && test "$BETTER_AUTH_URL" = "$1" && test "$DATABASE_URL" != "" && test -z "$RESEND_API_KEY$APIMART_API_KEY$FAL_KEY$OPENAI_API_KEY$ANTHROPIC_API_KEY$DEEPSEEK_API_KEY" && test "$S3_ENDPOINT" = http://s3:9000 && case "$DATABASE_URL" in *@postgres:5432/*) exit 0;; *) exit 1;; esac`,
    "sh",
    origin,
  ],
  { stdio: "ignore" },
);
const executablePath = [
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((path) => existsSync(path));

const browser = await chromium.launch({ executablePath, args: ["--no-proxy-server"] });
const context = await browser.newContext({
  baseURL: origin,
  locale: "en-US",
  viewport: { width: 1440, height: 900 },
  serviceWorkers: "block",
});
await context.route("**/*", (route) => {
  const url = new URL(route.request().url());
  if (url.origin === origin && !url.pathname.includes("generation-task")) return route.continue();
  return route.abort();
});
const page = await context.newPage();
page.setDefaultTimeout(20000);
async function login() {
  const email = `sample-${randomUUID()}@example.com`;
  await page.goto("/examples/");
  await page.locator("main button").first().click();
  const next = context.waitForEvent("page");
  await page.getByRole("link", { name: "Sign in" }).click();
  const tab = await next;
  await tab.locator("input[type=email]").fill(email);
  await tab.locator("button[type=submit]").click();
  await tab.locator("input[name=otp]").waitFor();
  const logs = spawnSync("docker", ["logs", "--tail", "100", api], { encoding: "utf8" });
  const line = `${logs.stdout}\n${logs.stderr}`
    .split("\n")
    .find((l) => l.includes(`to=${email} `) && l.includes(" otp="));
  const otp = line?.match(/otp=(\d{6})/)?.[1];
  if (!otp) throw Error("Local sign-in code unavailable");
  try {
    await tab.locator("input[name=otp]").fill(otp);
    await tab.locator("button[type=submit]").click();
  } catch {
    throw Error("Local sign-in failed");
  }
  await tab.waitForURL("**/app");
  await tab.close();
  console.log("Signed in to disposable Docker stack");
}
async function loadProject(id) {
  const response = await page.request.get(`/api/projects/${id}`, { maxRedirects: 0 });
  assert(response.ok());
  return (await response.json()).data.canvasData;
}
async function openEditor(flow) {
  if (flow) {
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const caption = page.locator("[data-timeline-narration]").first();
    await caption.waitFor();
    return caption;
  }
  await page.locator(".tl-shape").nth(5).waitFor();
  await page.waitForFunction(() =>
    Array.from(document.images).some((img) => img.src.includes("/media/") && img.naturalWidth > 0),
  );
}
async function checkSample(i, first) {
  const flow = i >= 2;
  const label = ["Sola", "Marea", "Beyond the last light.", "A little morning light."][i];
  await page.goto("/examples/");
  const card = page.locator("main button").nth(i);
  let creates = 0;
  if (i === 1) {
    page.on("request", (r) => {
      if (r.method() === "POST" && new URL(r.url()).pathname === "/api/projects") creates++;
    });
    await page.route(/\/api\/projects\/[a-f0-9-]+$/, (route) => route.fulfill({ status: 503 }), {
      times: 1,
    });
    await card.click();
    await page.getByText(/Import failed/).waitFor();
  }
  await card.click();
  await page.waitForURL(flow ? /\/flows\// : /\/canvas\//);
  if (i === 1) assert.equal(creates, 1, "A retried poster must reuse its empty project");
  const id = new URL(page.url()).pathname.split("/").pop();
  const caption = await openEditor(flow);
  const doc = await loadProject(id);
  const media = flow
    ? doc.nodes.flatMap((n) => (n.media ? [n.media.url] : []))
    : Object.values(doc.document.store)
        .filter((r) => r.typeName === "asset")
        .map((a) => a.props.src);
  assert.equal(media.length, flow ? 3 : 1);
  for (const src of media) {
    const url = new URL(src);
    assert.equal(url.origin, origin);
    assert(url.pathname.startsWith("/media/"));
    const response = await page.request.get(src, { maxRedirects: 0 });
    assert(response.ok() && /^(image|video)\//.test(response.headers()["content-type"]));
  }
  if (first) {
    assert.notEqual(id, first.id);
    assert.deepEqual(media, first.media);
    assert(!JSON.stringify(doc).includes(first.edit));
    assert(JSON.stringify(await loadProject(first.id)).includes(first.edit));
    console.log(`${label} — independent copies reuse confirmed media`);
    return;
  }
  const edit = `Test ${randomUUID().slice(0, 8)}`;
  const saved = page.waitForResponse(
    (r) =>
      r.ok() &&
      r.request().method() === "PATCH" &&
      r.url().includes(`/api/projects/${id}`) &&
      r.request().postData()?.includes(edit),
  );
  if (flow) {
    assert.equal(await caption.inputValue(), label);
    await caption.fill(edit);
  } else {
    const box = await page.locator(".tl-shape").filter({ hasText: label }).boundingBox();
    await page.mouse.dblclick(box.x + 65, box.y + box.height / 2);
    await page.locator(".ProseMirror-focused").waitFor();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(edit);
    await page.keyboard.press("Escape");
  }
  await saved;
  assert(JSON.stringify(await loadProject(id)).includes(edit));
  await page.reload();
  const reopened = await openEditor(flow);
  if (flow) assert.equal(await reopened.inputValue(), edit);
  else await page.locator(".tl-shape").filter({ hasText: edit }).waitFor();
  console.log(`${label} — import, owned media, edit, save and reload passed`);
  return { id, media, edit };
}
try {
  const start = Date.now();
  await login();
  const poster = await checkSample(0);
  const film = await checkSample(2);
  console.log("Respecting the local one-minute sign-in rate limit");
  await delay(Math.max(0, start + 63000 - Date.now()));
  await checkSample(1);
  await checkSample(3);
  await checkSample(0, poster);
  await checkSample(2, film);
} finally {
  await browser.close();
}
