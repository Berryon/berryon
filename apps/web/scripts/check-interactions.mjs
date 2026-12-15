import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { canvasId, flowId, installFixtures, origin } from "./interaction-fixtures.mjs";

const output = resolve(import.meta.dirname, "../../../artifacts/interactions");
const chrome = [
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((path) => existsSync(path));
// GitHub-hosted Linux runners have system Chrome. Minimal CI images may not.
if (!chrome && process.env.CI && process.platform === "linux") {
  execFileSync("pnpm", ["exec", "playwright-core", "install", "chromium", "--only-shell"], {
    stdio: "inherit",
  });
}
const browser = await chromium.launch({ executablePath: chrome });
try {
  const context = await browser.newContext({
    locale: "en-US",
    viewport: { width: 1470, height: 1033 },
    serviceWorkers: "block",
  });
  const profile = await installFixtures(context);
  await context.tracing.start({ screenshots: true, snapshots: true });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const menuItem = (name) => page.getByRole("menuitem", { name });
  const dialog = page.getByRole("dialog");
  async function openPicker(name) {
    await button("Add to message").click();
    await menuItem(name).click();
    await page.getByRole("menu").waitFor({ state: "detached" });
    await dialog.waitFor();
    await dialog.evaluate(async (node) => {
      await Promise.allSettled(node.getAnimations().map((animation) => animation.finished));
      if (!node.isConnected || !node.contains(document.activeElement))
        throw Error("Picker lost focus after menu exit");
    });
  }
  try {
    await page.goto(`${origin}/canvas/${canvasId}`);
    await openPicker("Skills");
    await button("Use this skill").click();
    await button("Remove skill").waitFor();
    await openPicker("Moodboard");
    await dialog.getByText("Blue sample", { exact: true }).click();
    await openPicker("Moodboard");
    await dialog.getByText("Using Blue sample").waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await openPicker("Prompt library");
    await dialog.getByRole("textbox").fill("studio");
    await dialog.getByText("Muted studio lighting", { exact: true }).click();
    await page
      .locator('[contenteditable="true"]')
      .filter({ hasText: "Muted studio lighting" })
      .first()
      .waitFor();
    await page.locator(".tl-canvas").click({ position: { x: 470, y: 400 } });
    await page.keyboard.press("a");
    await page.locator(".tl-shape").first().waitFor();
    console.log("PASS Canvas pickers, focus, insertion and A shortcut");

    const sidebar = page.locator("[data-app-sidebar]");
    await page.goto(`${origin}/projects`);
    await sidebar.getByRole("link", { name: "New", exact: true }).waitFor();
    await page.locator(`#owned-projects-panel a[href="/canvas/${canvasId}"]`).waitFor();
    assert.equal(await sidebar.locator('a[href^="/flows"]').count(), 0);
    assert.equal(
      await sidebar.getByRole("link", { name: "New", exact: true }).getAttribute("href"),
      "/canvas/new",
    );
    const deniedRequests = [];
    const trackVideo = (request) => {
      const { pathname } = new URL(request.url());
      if (
        pathname === `/api/projects/${flowId}` ||
        pathname === "/api/projects" ||
        pathname.startsWith("/api/flow-showcases/")
      )
        deniedRequests.push(pathname);
    };
    page.on("request", trackVideo);
    for (const path of ["/flows", "/flows/new", `/flows/${flowId}`]) {
      await page.goto(origin + path);
      await page.waitForURL(`${origin}/app`);
    }
    page.off("request", trackVideo);
    assert.deepEqual(deniedRequests, []);
    console.log("PASS Design-only navigation and all three denied video routes");

    profile.isAdmin = true;
    await page.goto(`${origin}/projects`);
    const newButton = sidebar.getByRole("button", { name: "New", exact: true });
    await newButton.click();
    assert.equal(await menuItem("Design").getAttribute("href"), "/canvas/new");
    assert.equal(await menuItem("Video").getAttribute("href"), "/flows/new");
    await page.keyboard.press("Escape");
    await page.getByRole("menu").waitFor({ state: "detached" });
    assert.ok(await newButton.evaluate((el) => el === document.activeElement));
    await sidebar.locator('a[href="/flows"]').click();
    const videoLink = page.locator(`#video-mine-panel a[href="/flows/${flowId}"]`);
    await videoLink.waitFor();
    assert.equal(await page.locator('#video-mine-panel a[href^="/canvas/"]').count(), 0);
    await videoLink.click();
    await page.waitForURL(`${origin}/flows/${flowId}`);
    console.log("PASS Admin chooser, Escape focus and My videos navigation");
    const node = (id) => page.locator(`.react-flow__node[data-id="${id}"]`);
    await node("first").click({ position: { x: 35, y: 50 } });
    await node("second").click({ button: "right", position: { x: 40, y: 180 } });
    const menu = page.getByRole("menu");
    await menu.waitFor();
    await menu.evaluate(async (el) => {
      await Promise.allSettled(el.getAnimations().map((animation) => animation.finished));
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > innerHeight || rect.left < 0 || rect.right > innerWidth)
        throw Error("Menu outside viewport");
    });
    await page.keyboard.press("Backspace");
    await node("second").waitFor({ state: "detached" });
    assert.equal(await node("first").count(), 1);
    console.log("PASS Flow menu placement and deletion target");

    await page.goto(`${origin}/assets?tab=account`);
    const bio = dialog.getByPlaceholder("A short public bio");
    // Wait for the session-backed profile before replacing its initial value.
    await page.waitForFunction(
      () => document.querySelector('[role="dialog"] textarea')?.value === "Original",
    );
    await bio.fill("Unsaved");
    assert.equal(await bio.inputValue(), "Unsaved");
    await dialog.getByRole("combobox").click();
    await page.getByRole("option", { name: "America/Louisville", exact: true }).click();
    await page.waitForFunction(() =>
      document
        .querySelector('[role="dialog"] [role="combobox"]')
        ?.textContent.includes("America/Louisville"),
    );
    assert.equal(await bio.inputValue(), "Unsaved");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await button("Select").click();
    await page.getByRole("checkbox").first().click();
    await button("Delete").click();
    const confirm = page.getByRole("alertdialog");
    await confirm.waitFor();
    assert.ok(
      await confirm
        .getByRole("button", { name: "Cancel" })
        .evaluate((el) => el === document.activeElement),
    );
    await page.keyboard.press("Escape");
    await confirm.waitFor({ state: "detached" });
    await button("Done").waitFor();
    assert.equal(await page.getByRole("checkbox", { checked: true }).count(), 1);
    console.log("PASS Nested select, account draft and canceling deletion");

    await page.goto(`${origin}/brand-kits/new`);
    await button("Advanced").click();
    const tone = page
      .getByText("Tone keywords, one per line", { exact: true })
      .locator("..")
      .locator("textarea");
    await tone.pressSequentially("calm voice");
    await tone.press("Enter");
    await tone.pressSequentially("bold");
    assert.equal(await tone.inputValue(), "calm voice\nbold");
    assert.deepEqual(errors, []);
    console.log("PASS Brand multiline input");
  } catch (error) {
    mkdirSync(output, { recursive: true });
    console.error(
      page.url(),
      errors.slice(0, 5),
      (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(0, 1200),
    );
    await context.tracing.stop({ path: resolve(output, "trace.zip") });
    throw error;
  }
} finally {
  await browser.close();
}
