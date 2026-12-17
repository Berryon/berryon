import assert from "node:assert/strict";

function shape(page, text) {
  return page.frameLocator("iframe").locator(".tl-shape").filter({ hasText: text });
}

async function edit(page, original, next) {
  await page.bringToFront();
  await shape(page, original).dblclick({ force: true, position: { x: 30, y: 10 } });
  await page.frameLocator("iframe").locator(".ProseMirror-focused").waitFor();
  await page.keyboard.press("ControlOrMeta+a");
  await Promise.all([
    page.waitForResponse(
      (res) =>
        res.request().method() === "PATCH" &&
        res.request().postData()?.includes(next) &&
        res.fromServiceWorker() &&
        res.ok(),
    ),
    page.keyboard.type(next).then(() => page.keyboard.press("Escape")),
  ]);
}

async function reset(page, status) {
  await page.bringToFront();
  await page.locator("#reset").click();
  const [res] = await Promise.all([
    page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/guest/reset/serum" && r.fromServiceWorker(),
    ),
    page.locator("dialog button[value=reset]").click(),
  ]);
  assert.equal(res.status(), status);
}

export async function checkTabs(browser, origin) {
  const context = await browser.newContext({
    baseURL: origin,
    viewport: { width: 1440, height: 900 },
    locale: "en-US",
  });
  try {
    context.setDefaultTimeout(15000);
    await context.route("**/*", (route) =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort(),
    );
    await context.routeWebSocket("**/*", (socket) => socket.close());
    const a = await context.newPage();
    const b = await context.newPage();
    for (const page of [a, b]) {
      await page.goto("/design");
      await shape(page, /^Sola$/).waitFor();
    }
    await edit(a, /^Sola$/, "Solara");
    await edit(b, /^Skin in balance/, "Fresh skin");
    await a.reload();
    await shape(a, /^Solara$/).waitFor();
    await shape(a, /^Fresh skin$/).waitFor();
    await reset(a, 200);
    await shape(a, /^Sola$/).waitFor();
    await edit(a, /^Sola$/, "New project");
    await reset(b, 409);
    await b.getByText("Example reset in another tab").waitFor();
    await a.reload();
    await shape(a, /^New project$/).waitFor();
    console.log("Concurrent poster edits merged and stale reset rejected");
  } finally {
    await context.close();
  }
}
