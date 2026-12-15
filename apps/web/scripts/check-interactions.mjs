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
  await installFixtures(context);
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

    await page.goto(`${origin}/flows/${flowId}`);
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

    const rail = (id) => page.locator(`[data-rail-panel="${id}"]`);
    const escapeTo = async (trigger) => {
      await page.keyboard.press("Escape");
      await page.waitForFunction(
        (element) =>
          document.activeElement === element && element.getAttribute("aria-expanded") === "false",
        await trigger.elementHandle(),
      );
    };
    const balance = page.locator("[data-balance-trigger]");
    if (await balance.count()) {
      await balance.click();
      await dialog.waitFor();
      await escapeTo(balance);
    }
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.mouse.move(640, 80);
    for (const id of ["add", "search", "assets", "templates", "history"]) {
      const trigger = rail(id);
      assert.equal(await trigger.getAttribute("aria-expanded"), "false");
      await trigger.focus();
      const tooltip = page.getByRole("tooltip", {
        name: await trigger.getAttribute("aria-label"),
        exact: true,
      });
      await tooltip.waitFor();
      await trigger.click();
      assert.equal(await trigger.getAttribute("aria-expanded"), "true");
      assert.equal(await page.locator('[data-rail-panel][aria-expanded="true"]').count(), 1);
      // Search handles Escape inside the panel. Opening it must focus the input
      // before an immediate keystroke can land on the rail instead.
      if (id === "search")
        assert.equal(await page.locator(".nf-node-search-input:focus").count(), 1);
      await escapeTo(trigger);
      await page.mouse.move(640, 80);
    }
    await rail("search").click();
    await rail("history").click();
    await page.locator(".nf-node-search").waitFor({ state: "detached" });
    await page.locator(".nf-history").waitFor();
    await button("Minimap").click();
    const film = page.locator("[data-film-toggle]");
    await film.click();
    await rail("search").click();
    await page.locator(".nf-node-search-input:focus").waitFor();
    const search = page.locator(".nf-node-search-input");
    const results = page.locator(".nf-node-search-results");
    const checkSelection = async (index) => {
      const selected = results.getByRole("option").nth(index);
      assert.equal(await selected.getAttribute("aria-selected"), "true");
      assert.ok(
        await selected.evaluate((el) => {
          const row = el.getBoundingClientRect();
          const bounds = el.closest(".nf-node-search-results").getBoundingClientRect();
          return row.top >= bounds.top - 1 && row.bottom <= bounds.bottom + 1;
        }),
        `Search result ${index} is off screen`,
      );
    };
    const moveDown = async () => {
      for (let i = 0; i < 5; i++) await search.press("ArrowDown");
      await checkSelection(5);
    };
    await moveDown();
    await page.locator(".nf-node-search-chip").nth(1).click();
    await checkSelection(0);
    await moveDown();
    await search.fill("shot");
    await checkSelection(0);
    await moveDown();
    await search.press("Escape");
    await checkSelection(0);
    await rail("history").click();
    const tabs = page.locator("[data-film-tab]");
    assert.equal(await tabs.count(), 4);
    for (const tab of await tabs.all()) {
      await tab.click();
      assert.equal(await tab.getAttribute("aria-selected"), "true");
      assert.equal(await page.locator('[role="tabpanel"]:visible').count(), 1);
    }
    const tasks = page.locator("[data-tasks-trigger]");
    await tasks.click();
    await page.locator("[data-tasks-popover]").waitFor();
    const surfaces = page.locator(
      ".nf-workbench-rail, .nf-workbench-bottom, .nf-minimap-shell, .nf-history, .nf-film-dock, .nf-tasks",
    );
    await surfaces.evaluateAll(async (elements) => {
      await Promise.allSettled(
        elements.flatMap((el) => el.getAnimations().map((animation) => animation.finished)),
      );
      if (elements.length !== 6) throw Error("Missing docked surface");
      const rects = elements.map((el) => el.getBoundingClientRect());
      for (const [i, a] of rects.entries()) {
        if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight)
          throw Error(`Outside viewport: ${elements[i].className}`);
        for (const [j, b] of rects.entries()) {
          if (i < j && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom)
            throw Error(`${elements[i].className} overlaps ${elements[j].className}`);
        }
      }
    });
    const batch = page.locator("[data-batch-toggle]");
    await batch.click();
    await escapeTo(batch);
    await escapeTo(tasks);
    await tabs.first().click();
    await escapeTo(film);
    await page.locator(".nf-history").waitFor();
    await rail("history").click();
    const help = page.locator("[data-shortcuts-trigger]");
    await help.click();
    await page.locator("[data-node-flow-shortcuts]").waitFor();
    await escapeTo(help);
    await page.setViewportSize({ width: 1470, height: 1033 });
    console.log("PASS Flow rail tooltips, panel exclusivity, 1024px layout, tabs and Escape focus");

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
