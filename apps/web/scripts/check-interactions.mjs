import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import {
  canvasId,
  dialogFlowId,
  flowId,
  installFixtures,
  origin,
  secondCanvasId,
} from "./interaction-fixtures.mjs";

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

const secondAccount = {
  id: "11111111-1111-4111-8111-111111111101",
  name: "Second Account",
  email: "second@example.test",
  isAdmin: false,
};
// Same-origin storage events are how Better Auth informs other tabs of a session change.
const notifySession = (tab) =>
  tab.evaluate(() => {
    localStorage.setItem(
      "better-auth.message",
      JSON.stringify({
        event: "session",
        data: { trigger: "updateUser" },
        clientId: crypto.randomUUID(),
      }),
    );
  });

const scenarios = {
  async canvas({ page, button, menuItem, dialog }) {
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
    await page.goto(`${origin}/canvas/${canvasId}`);
    const resize = page.getByRole("separator", { name: "Resize assistant panel" });
    await resize.focus();
    const startingWidth = Number(await resize.getAttribute("aria-valuenow"));
    await resize.press("End");
    assert.equal(
      await resize.getAttribute("aria-valuenow"),
      await resize.getAttribute("aria-valuemax"),
    );
    await resize.press("Home");
    assert.equal(
      await resize.getAttribute("aria-valuenow"),
      await resize.getAttribute("aria-valuemin"),
    );
    assert.ok(startingWidth > 0);
    console.log("PASS Canvas panel keyboard resize");
    await openPicker("Skills");
    await dialog.getByRole("button", { name: "Add to prompt", exact: true }).click();
    await dialog.waitFor({ state: "detached" });
    const skillChip = page.locator(
      '[data-agent-composer-input]:focus [data-composer-skill="photo-to-oil-painting"]',
    );
    await skillChip.getByRole("button", { name: "Remove skill", exact: true }).waitFor();
    await button("Preview Quiet studio").click();
    await dialog.getByText("Matte paper").waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await button("Quiet studio").click();
    await page.locator("[data-inspiration]").getByRole("button", { name: "Material" }).click();
    await button("Add direction to prompt").click();
    const composer = page.locator("[data-agent-composer-input]").first();
    await composer.filter({ hasText: "Matte paper" }).waitFor();
    assert.ok((await composer.innerText()).includes("Matte paper"));
    const readDraft = () =>
      page.evaluate(
        (key) => JSON.parse(localStorage.getItem(key) ?? "null"),
        `berryon-chat-draft:${canvasId}`,
      );
    const draft = await readDraft();
    const direction = draft.content
      .flatMap((block) => block.content ?? [])
      .find((node) => node.marks?.some((mark) => mark.type === "inspiration"));
    assert.deepEqual(direction.marks.find((mark) => mark.type === "inspiration").attrs.intent, {
      kind: "plan",
      selections: [{ cardId: "11111111-1111-4111-8111-111111111103", role: "material" }],
    });
    assert.equal(
      await composer.locator('[data-composer-skill="photo-to-oil-painting"]').count(),
      1,
    );
    console.log("PASS Visual references preview, Escape and draft insertion");
    await button("Model preferences").click();
    const automatic = dialog.getByRole("switch", { name: "Auto" });
    const models = dialog.getByRole("checkbox");
    const wasAuto = await automatic.isChecked();
    if (wasAuto) {
      assert.equal(await models.first().isDisabled(), true);
      await automatic.click();
    }
    const model = dialog.locator('input[type="checkbox"]:enabled').first();
    const selected = await model.isChecked();
    await model.press("Space");
    assert.equal(await model.isChecked(), !selected);
    await model.press("Enter");
    assert.equal(await model.isChecked(), selected);
    if (wasAuto) await automatic.click();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    console.log("PASS Model preferences keyboard toggle and Auto lock");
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
    await page.locator('[contenteditable="true"]:focus').waitFor();
    console.log("PASS Canvas pickers, focus, insertion and A shortcut");
    const rename = page.locator("[data-media-label] > button:enabled").first();
    await rename.focus();
    for (const key of ["Enter", "Escape"]) {
      await page.keyboard.press("Enter");
      const input = page.locator("[data-media-label] input:focus");
      await input.fill(key === "Enter" ? "New name" : "Discard this");
      await input.press(key);
      await page.locator('[data-media-label] > button[aria-label="New name"]:focus').waitFor();
    }
    console.log("PASS Media rename restores keyboard focus on commit and cancel");
  },

  async sessions({
    page,
    button,
    menuItem,
    dialog,
    node,
    menu,
    context,
    profile,
    delays,
    errors,
    openSettings,
  }) {
    const sidebar = page.locator("[data-app-sidebar]");
    await page.goto(`${origin}/projects`);
    await sidebar.locator('a[href="/flows"]').waitFor();
    await page.locator(`#owned-projects-panel a[href="/canvas/${canvasId}"]`).waitFor();
    async function checkAccountMenu(tab, isAdmin) {
      const nav = tab.locator("[data-app-sidebar]");
      await nav.locator('a[href="/flows"]').waitFor();
      assert.equal(
        await nav
          .locator(
            'a[href="/admin"], [data-sidebar-recents], a[href^="/flows/"], a[href^="/canvas/"]',
          )
          .count(),
        0,
      );
      const trigger = nav.locator("[data-sidebar-account-trigger]");
      await trigger.click();
      const menu = tab.getByRole("menu");
      await menu.getByRole("menuitem", { name: "Settings" }).waitFor();
      assert.equal(await menu.locator('a[href="/admin"]').count(), isAdmin ? 1 : 0);
      assert.equal(await menu.getByRole("tab").count(), 0);
      await menu.getByRole("menuitem", { name: "What's new" }).waitFor();
      await tab.keyboard.press("Escape");
      await menu.waitFor({ state: "detached" });
      await trigger.and(tab.locator(":focus")).waitFor();
    }
    await checkAccountMenu(page, false);
    await button("Collapse").click();
    await checkAccountMenu(page, false);
    await button("Expand").click();
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Open menu").click();
    const sheet = page.getByRole("dialog", { name: "Berryon navigation" });
    await sheet.locator("[data-sidebar-account-trigger]").click();
    const languages = page.getByRole("menuitemradio");
    await languages.last().waitFor();
    assert.equal(await languages.count(), 2);
    for (const option of await languages.all()) {
      const box = await option.boundingBox();
      assert.ok(box && box.x >= 0 && box.x + box.width <= 390);
    }
    await menuItem("Settings").click();
    await sheet.waitFor({ state: "detached" });
    const settings = page.getByRole("dialog", { name: "Settings" });
    await settings.locator(":focus").waitFor();
    await page.keyboard.press("Escape");
    await settings.waitFor({ state: "detached" });
    await page.setViewportSize({ width: 1470, height: 1033 });
    console.log(
      "PASS Sidebar fold, account permissions, mobile language layout and Settings focus",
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
    const newButton = sidebar.getByRole("button", { name: "New", exact: true });
    await newButton.click();
    assert.equal(await menuItem("Design").getAttribute("href"), "/canvas/new");
    assert.equal(await menuItem("Video").getAttribute("href"), "/flows/new");
    await page.keyboard.press("Escape");
    await page.getByRole("menu").waitFor({ state: "detached" });
    await newButton.and(page.locator(":focus")).waitFor();
    assert.ok(await newButton.evaluate((el) => el === document.activeElement));
    await sidebar.locator('a[href="/flows"]').click();
    const videoLink = page.locator(`#video-mine-panel a[href="/flows/${flowId}"]`);
    await videoLink.waitFor();
    assert.equal(await page.locator('#video-mine-panel a[href^="/canvas/"]').count(), 0);
    await videoLink.click();
    await page.waitForURL(`${origin}/flows/${flowId}`);
    await page.getByRole("link", { name: "Back to videos" }).click();
    await page.waitForURL(`${origin}/flows`);
    await videoLink.click();
    await page.waitForURL(`${origin}/flows/${flowId}`);
    async function checkTemplatePublishing(isAdmin) {
      await button("Project menu").click();
      await menuItem("New canvas").waitFor();
      assert.equal(await menuItem("Publish as template…").count(), isAdmin ? 1 : 0);
      await page.keyboard.press("Escape");
      await menuItem("New canvas").waitFor({ state: "detached" });
    }
    await checkTemplatePublishing(false);
    console.log("PASS Member chooser, Escape focus, My videos round trip and hidden publishing");

    profile.isAdmin = true;
    await page.goto(`${origin}/flows/${flowId}`);
    await checkTemplatePublishing(true);
    const share = button("Share");
    await share.click();
    await dialog.getByRole("switch", { name: "Link access" }).waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    const shareElement = await share.elementHandle();
    await page.waitForFunction((el) => document.activeElement === el, shareElement, {
      timeout: 2000,
    });
    console.log("PASS Flow share dialog returns focus on Escape");
    await node("first").click({ position: { x: 35, y: 50 } });
    await node("second").click({ button: "right", position: { x: 40, y: 180 } });
    await menu.waitFor();
    await menu.evaluate(async (el) => {
      await Promise.allSettled(el.getAnimations().map((animation) => animation.finished));
      const rect = el.getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > innerHeight || rect.left < 0 || rect.right > innerWidth)
        throw Error("Menu outside viewport");
    });
    const pendingEdit = Promise.withResolvers();
    delays.set(`/api/projects/${flowId}`, pendingEdit.promise);
    await page.keyboard.press("Backspace");
    await node("second").waitFor({ state: "detached" });
    assert.equal(await node("first").count(), 1);
    console.log("PASS Flow menu placement and deletion target");

    const otherTab = await context.newPage();
    otherTab.on("pageerror", (error) => errors.push(error.message));
    await otherTab.goto(`${origin}/projects`);
    const otherSidebar = otherTab.locator("[data-app-sidebar]");
    await checkAccountMenu(otherTab, true);
    await otherTab.locator(`#owned-projects-panel a[href="/canvas/${canvasId}"]`).waitFor();
    const firstNode = await node("first").elementHandle();
    // Force a background profile refresh while the editor has a local deletion. A cold
    // remount would restore both original nodes from the fixture.
    await openSettings("billing");
    delays.set("/api/user/me", Promise.resolve(503));
    const failed = page.waitForResponse((res) => res.status() === 503);
    await button("Refresh balance").click();
    await failed;
    const retry = Promise.withResolvers();
    delays.set("/api/user/me", retry.promise);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await node("first").waitFor({ state: "hidden" });
    assert.ok(await firstNode.evaluate((el) => el.isConnected && !!el.closest("[inert]")));
    await page.keyboard.press("Backspace");
    retry.resolve();
    delays.delete("/api/user/me");
    await node("first").waitFor();
    assert.ok(await firstNode.evaluate((el) => el.isConnected));
    assert.equal(await node("second").count(), 0);
    pendingEdit.resolve();
    delays.clear();
    console.log("PASS Background 503 suspends the editor and retry preserves local changes");

    const rechecked = page.waitForResponse("**/api/auth/get-session*");
    await notifySession(otherTab);
    await rechecked;
    await node("first").waitFor();
    assert.ok(await firstNode.evaluate((el) => el.isConnected));
    await page.getByRole("link", { name: "Back to videos" }).click();
    await videoLink.waitFor();
    await newButton.click();
    await menuItem("Video").waitFor();

    const previous = { ...profile };
    Object.assign(profile, secondAccount);
    const session = Promise.withResolvers();
    const nextProfile = Promise.withResolvers();
    delays.set("/api/auth/get-session", session.promise);
    delays.set("/api/user/me", nextProfile.promise);
    page.on("request", trackVideo);
    await notifySession(otherTab);
    await videoLink.waitFor({ state: "detached" });
    await menuItem("Video").waitFor({ state: "detached" });
    const privileged = 'a[href="/admin"],a[href^="/flows"],[data-sidebar-new-trigger]';
    assert.equal(await page.locator(privileged).count(), 0);
    session.resolve();
    await sidebar.getByText("Second Account", { exact: true }).waitFor();
    assert.equal(await page.locator(privileged).count(), 0);
    assert.equal(await page.getByText("Interaction test", { exact: true }).count(), 0);
    page.off("request", trackVideo);
    assert.deepEqual(deniedRequests, []);
    nextProfile.resolve();
    delays.clear();
    await page.waitForURL(`${origin}/flows`);
    await checkAccountMenu(page, false);
    await sidebar.locator('a[href="/flows"]').waitFor();
    await page.locator("#video-templates-panel").waitFor();
    assert.equal(await page.locator('a[href="/admin"]').count(), 0);
    assert.equal(await page.locator(`a[href="/flows/${flowId}"]`).count(), 0);

    await notifySession(page);
    await otherSidebar.getByText("Second Account", { exact: true }).waitFor();
    await otherTab.locator(`#owned-projects-panel a[href="/canvas/${secondCanvasId}"]`).waitFor();
    assert.equal(await otherTab.locator(`a[href="/canvas/${canvasId}"]`).count(), 0);
    await otherSidebar.locator('a[href="/flows"]').waitFor();
    await checkAccountMenu(otherTab, false);
    assert.equal(await otherTab.locator(`a[href="/flows/${flowId}"]`).count(), 0);
    console.log("PASS Two-tab switch hides pending actions and isolates Admin and cached projects");

    const ordinary = { ...profile };
    Object.assign(profile, previous, { isAdmin: false });
    const create = Promise.withResolvers();
    delays.set("/api/projects", create.promise);
    const isCreate = (request) =>
      request.method() === "POST" && new URL(request.url()).pathname === "/api/projects";
    const creating = otherTab.waitForRequest(isCreate);
    let creates = 0;
    otherTab.on("request", (request) => {
      if (isCreate(request)) creates++;
    });
    await otherTab.goto(`${origin}/flows/new`);
    assert.equal((await creating).headers()["x-expected-user-id"], previous.id);
    const sameLogin = otherTab.waitForResponse("**/api/auth/get-session*");
    await notifySession(page);
    await sameLogin;
    await otherTab.getByRole("link", { name: "Back to videos" }).waitFor();
    create.resolve();
    delays.clear();
    await otherTab.waitForURL(`${origin}/flows/${flowId}`);
    await otherTab.locator('.react-flow__node[data-id="first"]').waitFor();
    Object.assign(profile, ordinary);
    await notifySession(page);
    await otherTab.waitForURL(`${origin}/app`);
    await otherSidebar.getByText("Second Account", { exact: true }).waitFor();
    await otherSidebar.locator('a[href="/flows"]').waitFor();
    await checkAccountMenu(otherTab, false);
    assert.equal(creates, 1);
    console.log("PASS Member session recheck creates once and account switch closes the editor");

    Object.assign(profile, previous, { isAdmin: false });
    const delayedCreate = Promise.withResolvers();
    delays.set("/api/projects", delayedCreate.promise);
    const started = otherTab.waitForRequest(isCreate);
    await otherTab.goto(`${origin}/flows/new`);
    await started;
    Object.assign(profile, ordinary);
    await notifySession(page);
    await otherTab.waitForURL(`${origin}/app`);
    delayedCreate.resolve();
    delays.clear();
    await otherSidebar.locator('a[href="/flows"]').waitFor();
    assert.equal(creates, 2);
    assert.equal(otherTab.url(), `${origin}/app`);
    console.log("PASS Switching accounts during video creation never creates for the new account");

    Object.assign(profile, previous);
    await page.goto(`${origin}/flows/${flowId}`);
    await node("first").waitFor();
    await openSettings("billing");
    profile.isAdmin = false;
    const demoted = page.waitForResponse("**/api/user/me");
    await button("Refresh balance").click();
    await demoted;
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await checkTemplatePublishing(false);
    assert.equal(page.url(), `${origin}/flows/${flowId}`);
    await node("first").waitFor();
    Object.assign(profile, previous);
    console.log("PASS Same-account demotion removes publishing and preserves editing");
  },

  async flow({ page, menuItem, dialog, node, menu, profile }) {
    profile.isAdmin = true;
    // Fullscreen node dialogs cancel the shared Dialog's centering translate. The production
    // CSS minifier once dropped that override, shifting them half a viewport up-left.
    async function assertFullscreen(name) {
      await dialog.evaluate(async (el, label) => {
        await Promise.allSettled(el.getAnimations().map((animation) => animation.finished));
        const rect = el.getBoundingClientRect();
        const actual = [rect.x, rect.y, rect.width, rect.height].join(",");
        const expected = [0, 0, innerWidth, innerHeight].join(",");
        if (actual !== expected) throw Error(`${label} covers ${actual}, not ${expected}`);
      }, name);
      // Focus stays trapped inside the dialog.
      for (let i = 0; i < 4; i++) {
        await page.keyboard.press("Tab");
        assert.ok(await dialog.evaluate((el) => el.contains(document.activeElement)), name);
      }
    }
    await page.goto(`${origin}/flows/${dialogFlowId}`);
    await node("notes").locator("[data-text-node-body]").dblclick();
    const textEditor = node("notes").locator("[data-text-node-editor]");
    const textInput = textEditor.locator("[contenteditable]");
    await textEditor.locator("[contenteditable]:focus").waitFor();
    await page.keyboard.type(" more");
    assert.equal(await textInput.innerText(), "Opening line more");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Delete");
    assert.equal(await textInput.innerText(), "Opening line mor");
    await page.keyboard.type("e");
    await page.keyboard.press("Escape");
    await textEditor.waitFor({ state: "detached" });
    const focusedNode = (id) =>
      page.waitForFunction(
        (id) =>
          document.activeElement?.closest(".react-flow__node")?.getAttribute("data-id") === id,
        id,
      );
    await focusedNode("notes");
    await node("notes").getByText("Opening line more").waitFor();
    await node("picture").click();
    const toolbar = page.getByRole("toolbar", { name: "Image actions" });
    await toolbar.getByRole("button", { name: "More", exact: true }).click();
    await menuItem("Preview").click();
    await dialog.waitFor();
    await assertFullscreen("Media preview");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await focusedNode("picture");
    console.log("PASS Flow in-place text editor and media preview");
    const nodeComposer = page.locator("[data-composer-side]");
    const [composerBox, pictureBox, toolbarBox] = await Promise.all(
      [nodeComposer, node("picture"), toolbar].map((target) => target.boundingBox()),
    );
    for (const other of [pictureBox, toolbarBox])
      assert.ok(
        composerBox.x + composerBox.width <= other.x ||
          other.x + other.width <= composerBox.x ||
          composerBox.y + composerBox.height <= other.y ||
          other.y + other.height <= composerBox.y,
        "Composer does not cover its node or toolbar",
      );
    console.log("PASS Flow composer stays clear of its node");
    const editImage = toolbar.getByRole("button", { name: "Repaint", exact: true });
    await editImage.click();
    const mask = dialog.locator("canvas");
    const createImage = dialog.getByRole("button", { name: /^Create image/ });
    const instruction = dialog.getByRole("textbox");
    await instruction.fill("flowers");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Delete");
    assert.equal(await instruction.inputValue(), "flower");
    assert.ok(await createImage.isDisabled());
    await mask.click();
    assert.ok(await createImage.isEnabled());
    await dialog.getByRole("button", { name: "Undo", exact: true }).click();
    assert.ok(await createImage.isDisabled());
    await mask.click();
    await dialog.getByRole("button", { name: "Clear", exact: true }).click();
    assert.ok(await createImage.isDisabled());
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await page.waitForFunction(
      (el) => el === document.activeElement,
      await editImage.elementHandle(),
    );
    assert.equal(await node("picture").count(), 1);
    console.log("PASS Flow mask editing owns Delete, Backspace, Undo, Clear and Escape");

    // Cmd/Ctrl+V with the context menu open closes it and pastes through the native `paste`
    // event; the permission-gated async clipboard API (which may prompt) is never read.
    await page.evaluate(() => {
      window.__clipboardReads = 0;
      const clipboard = navigator.clipboard;
      const read = clipboard.readText.bind(clipboard);
      clipboard.readText = () => {
        window.__clipboardReads++;
        return read();
      };
    });
    const flowNodes = page.locator(".react-flow__node");
    await node("picture").click();
    await page.keyboard.press("ControlOrMeta+C");
    const count = await flowNodes.count();
    await page
      .locator(".react-flow__pane")
      .click({ button: "right", position: { x: 640, y: 760 } });
    await menu.waitFor();
    await page.keyboard.press("ControlOrMeta+V");
    await menu.waitFor({ state: "detached" });
    await page.waitForFunction(
      (expected) => document.querySelectorAll(".react-flow__node").length === expected,
      count + 1,
    );
    assert.equal(await page.evaluate(() => window.__clipboardReads), 0);
    console.log("PASS Flow Cmd/Ctrl+V with the context menu open pastes natively");
    await page.locator('[data-playlist-open="playlist"]').click();
    const clips = page.locator(".nf-playlist-list");
    await clips.locator(".nf-playlist-clip-duration").waitFor();
    assert.ok(await clips.evaluate((el) => el.scrollWidth <= el.clientWidth));
    console.log("PASS Long playlist titles keep clip controls inside the panel");
    await page.goto(`${origin}/flows/${flowId}`);
    await node("first").waitFor();
    const assets = page.locator("[data-canvas-top-bar] button[aria-pressed]");
    const agent = page.locator("aside").first();
    const chromeBars = page.locator(
      "aside, nav[aria-label], [data-canvas-top-bar], [data-canvas-top-bar-actions], [role=region][aria-label]",
    );
    const checkBars = (expected) =>
      chromeBars.evaluateAll(async (elements, count) => {
        await Promise.allSettled(
          elements.flatMap((el) => el.getAnimations().map((animation) => animation.finished)),
        );
        if (elements.length !== count) throw Error(`Expected ${count} bars: ${elements.length}`);
        const rects = elements.map((el) => el.getBoundingClientRect());
        for (const [i, a] of rects.entries()) {
          if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight)
            throw Error(`Outside viewport: ${elements[i].outerHTML.slice(0, 120)}`);
          for (const [j, b] of rects.entries())
            if (
              i < j &&
              a.left < b.right &&
              b.left < a.right &&
              a.top < b.bottom &&
              b.top < a.bottom
            )
              throw Error(`Bars ${i} and ${j} overlap`);
        }
      }, expected);
    await agent.waitFor();
    await checkBars(5);
    await assets.click();
    await page.locator("aside").nth(1).waitFor();
    await checkBars(6);
    await page.keyboard.press("Escape");
    await page.locator("aside").nth(1).waitFor({ state: "detached" });
    assert.ok(await assets.evaluate((element) => element === document.activeElement));
    await page.setViewportSize({ width: 900, height: 768 });
    await page.waitForFunction(() => {
      const stage = document.querySelector(".react-flow").getBoundingClientRect();
      return innerWidth === 900 && stage.right === 900;
    });
    const launcher = page.locator("[data-agent-launcher]");
    await assets.click();
    await launcher.waitFor();
    assert.equal(await assets.getAttribute("aria-pressed"), "true");
    await page.keyboard.press("ControlOrMeta+/");
    await launcher.waitFor({ state: "detached" });
    assert.equal(await assets.getAttribute("aria-pressed"), "false");
    await checkBars(5);
    console.log("PASS Flow Agent and Assets dock beside the canvas and swap when space is tight");

    const placement = () =>
      page.locator(".react-flow__viewport").evaluate((element) => element.style.transform);
    const before = await placement();
    await page.locator(".react-flow__pane").click({ position: { x: 20, y: 300 } });
    await page.keyboard.press("h");
    const first = await node("first").boundingBox();
    await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2);
    await page.mouse.down();
    await page.mouse.move(first.x + first.width / 2 + 60, first.y + first.height / 2 + 30, {
      steps: 4,
    });
    await page.mouse.up();
    assert.notEqual(await placement(), before);
    assert.equal(await page.locator(".react-flow__node.selected").count(), 0);
    await page.keyboard.press("v");
    await page.locator("[data-agent-composer-input]").click();
    await page.keyboard.type("vh?");
    assert.equal(await dialog.count(), 0);
    await page.keyboard.press("ControlOrMeta+/");
    await launcher.waitFor();
    await page.locator(".react-flow__pane").click({ position: { x: 20, y: 300 } });
    await page.keyboard.press("Shift+?");
    await dialog.waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    console.log("PASS Flow hand tool pans over nodes and typing never triggers canvas keys");

    await page.keyboard.press("Escape");
    await page.locator(".react-flow__pane").focus();
    await page.evaluate(() => document.activeElement?.blur());
    const surface = page.locator("[data-canvas-comment-surface]");
    const commentInput = page.locator("[data-comment-form] textarea");
    const nodeCount = await page.locator(".react-flow__node").count();
    await page.keyboard.press("c");
    await page.keyboard.press("Enter");
    await commentInput.waitFor();
    await page.keyboard.type("too vch dark");
    assert.equal(await commentInput.inputValue(), "too vch dark");
    await page.keyboard.press("Escape");
    await commentInput.waitFor({ state: "detached" });
    assert.ok(await surface.evaluate((el) => el === document.activeElement));
    await page.keyboard.press("Enter");
    assert.equal(await commentInput.inputValue(), "too vch dark");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.getByRole("button", { name: "Open discussion 1" }).waitFor();
    await page.keyboard.press("Escape");
    await surface.waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Open discussion 1" }).click();
    const thread = page.locator("[data-review-thread]");
    await thread.getByText("too vch dar", { exact: true }).waitFor();
    await page.waitForFunction(() => document.activeElement?.matches("[data-review-thread]"));
    await page.keyboard.press("Delete");
    assert.equal(await page.locator(".react-flow__node").count(), nodeCount);
    await page.keyboard.press("Escape");
    await thread.waitFor({ state: "detached" });
    await page.waitForFunction(() =>
      document.activeElement?.hasAttribute("data-review-comments-toggle"),
    );
    console.log("PASS Flow comments own their keys and return focus");
    await page.setViewportSize({ width: 1470, height: 1033 });
  },

  async account({ page, button, dialog, context, profile, delays, errors, openSettings }) {
    profile.isAdmin = true;
    const previous = { ...profile };
    const ordinary = { ...profile, ...secondAccount };
    const otherTab = await context.newPage();
    otherTab.on("pageerror", (error) => errors.push(error.message));
    await otherTab.goto(`${origin}/app`);
    await page.goto(`${origin}/assets?tab=account`);
    const bio = dialog.getByPlaceholder("A short public bio");
    const name = dialog.locator("#name");
    const save = button("Save Changes");
    // Switch the server-side account before the original tab receives a storage event.
    await save.and(page.locator(":enabled")).waitFor();
    await name.fill("Stale name");
    await bio.fill("Stale draft");
    const lateSave = Promise.withResolvers();
    const firstWrite = Promise.withResolvers();
    delays.set("/api/profiles/update", (req) => {
      firstWrite.resolve(req);
      return lateSave.promise;
    });
    await save.click();
    const profileRequest = await firstWrite.promise;
    const lateName = page.waitForResponse(
      (res) => res.request().method() === "PATCH" && res.url().endsWith("/api/user/me"),
    );
    Object.assign(profile, ordinary);
    lateSave.resolve();
    delays.clear();
    const rejected = await lateName;
    assert.equal(rejected.status(), 401);
    assert.equal(profile.name, ordinary.name);
    assert.equal(profileRequest.headers()["x-expected-user-id"], previous.id);
    assert.equal(rejected.request().headers()["x-expected-user-id"], previous.id);
    Object.assign(profile, previous);
    console.log("PASS Delayed switch notification cannot redirect the second profile write");

    await page.goto(`${origin}/assets?tab=account`);
    await page.getByText("Test 1", { exact: true }).waitFor();
    await save.and(page.locator(":enabled")).waitFor();
    // Name-only writes must also be pinned when the session atom still holds the old login.
    await name.fill("Stale name only");
    Object.assign(profile, ordinary);
    const direct = page.waitForResponse(
      (res) => res.request().method() === "PATCH" && res.url().endsWith("/api/user/me"),
    );
    await save.click();
    assert.equal((await direct).status(), 401);
    assert.equal(profile.name, ordinary.name);
    const uncertain = Promise.withResolvers();
    delays.set("/api/auth/get-session", uncertain.promise);
    const privateRequests = [];
    const recordPrivateRead = (req) => {
      if (
        ["/api/user/balance/history", "/api/assets/list"].includes(new URL(req.url()).pathname) &&
        req.method() !== "OPTIONS"
      )
        privateRequests.push(req.url());
    };
    page.on("request", recordPrivateRead);
    await notifySession(otherTab);
    await save.and(page.locator(":disabled")).waitFor();
    assert.equal(await page.getByText("Test 1", { exact: true }).count(), 0);
    await button("Usage").click();
    const sessionFailed = page.waitForResponse(
      (res) => res.status() === 503 && res.url().includes("/api/auth/get-session"),
    );
    uncertain.resolve(503);
    await sessionFailed;
    assert.equal(await page.getByText("Second asset 1", { exact: true }).count(), 0);
    assert.equal(await dialog.getByText(`Usage for ${ordinary.email}`).count(), 0);
    assert.deepEqual(privateRequests, []);
    page.off("request", recordPrivateRead);
    Object.assign(profile, previous);
    delays.clear();
    const usageRead = page.waitForRequest(
      (req) => req.method() === "GET" && req.url().includes("/api/user/balance/history"),
    );
    await notifySession(otherTab);
    await dialog.getByText(`Usage for ${previous.email}`).waitFor();
    assert.equal((await usageRead).headers()["x-expected-user-id"], previous.id);
    await page.getByText("Test 1", { exact: true }).waitFor();
    assert.equal(await dialog.getByText(`Usage for ${ordinary.email}`).count(), 0);
    console.log("PASS An unresolved or failed session check hides assets and pauses usage reads");
    await button("Account").click();
    const writes = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (
        (path === "/api/profiles/update" && request.method() === "POST") ||
        (path === "/api/user/me" && request.method() === "PATCH")
      )
        writes.push({ path, body: request.postDataJSON(), owner: profile.id });
    });
    await button("Usage").click();
    await dialog.getByText(`Usage for ${profile.email}`).waitFor();
    await button("Account").click();
    await page.getByText("Test 1", { exact: true }).waitFor();
    await save.and(page.locator(":enabled")).waitFor();
    await name.fill("Name only");
    const sameUser = Promise.withResolvers();
    delays.set("/api/auth/get-session", sameUser.promise);
    await notifySession(otherTab);
    await save.and(page.locator(":disabled")).waitFor();
    await save.evaluate((button) => button.click());
    assert.equal(await bio.inputValue(), previous.bio);
    assert.equal(await dialog.locator("#profile-website").inputValue(), previous.website);
    assert.equal(await name.inputValue(), "Name only");
    assert.deepEqual(writes, []);
    sameUser.resolve();
    delays.clear();
    await save.click();
    await dialog.getByText("Saved successfully").waitFor();
    assert.deepEqual(writes, [
      { path: "/api/user/me", body: { name: "Name only" }, owner: previous.id },
    ]);
    assert.equal(profile.bio, previous.bio);
    assert.equal(profile.website, previous.website);
    console.log("PASS Same-user recheck preserves drafts and name-only save omits public fields");

    const firstSave = Promise.withResolvers();
    delays.set("/api/profiles/update", firstSave.promise);
    await name.fill("Never send to B");
    await bio.fill("A profile");
    const submitted = page.waitForRequest("**/api/profiles/update");
    await save.click();
    await submitted;
    const checking = Promise.withResolvers();
    delays.set("/api/auth/get-session", checking.promise);
    Object.assign(profile, ordinary);
    const switching = page.waitForRequest("**/api/auth/get-session*");
    await notifySession(otherTab);
    await switching;
    await dialog.getByRole("combobox").and(page.locator(":disabled")).waitFor();
    firstSave.resolve();
    await save.and(page.locator(":disabled")).waitFor();
    await save.evaluate((button) => button.click());
    assert.equal(await name.inputValue(), "Never send to B");
    assert.equal(await bio.inputValue(), "A profile");
    assert.deepEqual(writes.slice(1), [
      { path: "/api/profiles/update", body: { bio: "A profile" }, owner: previous.id },
    ]);
    checking.resolve();
    delays.clear();
    await page.getByText("Second asset 1", { exact: true }).waitFor();
    assert.equal(await page.getByText("Test 1", { exact: true }).count(), 0);
    await openSettings("account");
    await button("Usage").click();
    await dialog.getByText(`Usage for ${ordinary.email}`).waitFor();
    assert.equal(await dialog.getByText(`Usage for ${previous.email}`).count(), 0);
    assert.equal(writes.length, 2);
    await otherTab.close();
    Object.assign(profile, previous);
    console.log("PASS Switching owners blocks both save steps and clears assets and usage history");

    await page.goto(`${origin}/assets?tab=account`);
    // Wait for the session-backed profile before replacing its initial value.
    await page.waitForFunction(
      () => document.querySelector('[role="dialog"] textarea')?.value === "Original",
    );
    await bio.fill("Unsaved");
    assert.equal(await bio.inputValue(), "Unsaved");
    await dialog.getByRole("combobox").click();
    const timezone = page.waitForRequest("**/api/user/timezone");
    await page.getByRole("option", { name: "America/Louisville", exact: true }).click();
    assert.equal((await timezone).headers()["x-expected-user-id"], previous.id);
    await page.waitForFunction(() =>
      document
        .querySelector('[role="dialog"] [role="combobox"]')
        ?.textContent.includes("America/Louisville"),
    );
    assert.equal(await bio.inputValue(), "Unsaved");
    await name.fill("Updated together");
    await save.click();
    await dialog.getByText("Saved successfully").waitFor();
    assert.deepEqual(writes.slice(2), [
      { path: "/api/profiles/update", body: { bio: "Unsaved" }, owner: previous.id },
      { path: "/api/user/me", body: { name: "Updated together" }, owner: previous.id },
    ]);
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "detached" });
    await button("Select").click();
    const firstAsset = page.getByRole("checkbox").first();
    await firstAsset.press("Space");
    assert.ok(await firstAsset.isChecked());
    await firstAsset.press("Enter");
    assert.equal(await firstAsset.isChecked(), false);
    await firstAsset.click();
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
    const palette = page.getByRole("heading", { name: "Primary palette" }).locator("../..");
    const addColor = palette.getByRole("button", { name: "Add", exact: true });
    await addColor.click();
    await addColor.click();
    const names = palette.getByPlaceholder("Name", { exact: true });
    await names.last().pressSequentially("Ocean");
    const lastName = await names.last().elementHandle();
    await palette.getByRole("button", { name: "Remove color" }).first().click();
    assert.equal(await lastName.evaluate((input) => input.isConnected && input.value), "Ocean");
    console.log("PASS Duplicate palette colors preserve the surviving input");
    await button("Advanced").click();
    const tone = page
      .getByText("Tone keywords, one per line", { exact: true })
      .locator("..")
      .locator("textarea");
    await tone.pressSequentially("calm voice");
    await tone.press("Enter");
    await tone.pressSequentially("bold");
    assert.equal(await tone.inputValue(), "calm voice\nbold");
    console.log("PASS Brand multiline input");
  },
};

let traceClaimed = false;
async function runGroup(browser, ...checks) {
  const context = await browser.newContext({
    locale: "en-US",
    viewport: { width: 1470, height: 1033 },
    serviceWorkers: "block",
  });
  const delays = new Map();
  const profile = await installFixtures(context, delays);
  await context.tracing.start({ screenshots: true, snapshots: true });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const menuItem = (name) => page.getByRole("menuitem", { name });
  const dialog = page.getByRole("dialog");
  const openSettings = (tab) =>
    page.evaluate((tab) => {
      history.replaceState(history.state, "", `?tab=${tab}`);
      window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
    }, tab);
  const node = (id) => page.locator(`.react-flow__node[data-id="${id}"]`);
  const menu = page.getByRole("menu");
  try {
    const fixtures = {
      page,
      button,
      menuItem,
      dialog,
      node,
      menu,
      context,
      profile,
      delays,
      errors,
      openSettings,
    };
    for (const check of checks) await check(fixtures);
    assert.deepEqual(errors, []);
  } catch (error) {
    const trace = traceClaimed ? `trace-${checks[0].name}.zip` : "trace.zip";
    traceClaimed = true;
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
    await context.tracing.stop({ path: resolve(output, trace) });
    throw error;
  } finally {
    await context.close();
  }
}

const browser = await chromium.launch({ executablePath: chrome });
try {
  const results = await Promise.allSettled([
    runGroup(browser, scenarios.canvas, scenarios.flow),
    runGroup(browser, scenarios.sessions),
    runGroup(browser, scenarios.account),
  ]);
  const errors = results
    .filter((result) => result.status === "rejected")
    .map((result) => result.reason);
  if (errors.length) throw new AggregateError(errors, "Browser interaction checks failed");
} finally {
  await browser.close();
}
