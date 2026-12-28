import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createInstance } from "i18next";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";
import { canvas as enCanvas } from "@/locales/en/canvas";
import { nodeFlow as en } from "@/locales/en/node-flow";
import { canvas as zhCanvas } from "@/locales/zh-CN/canvas";
import { nodeFlow as zh } from "@/locales/zh-CN/node-flow";
import { nodeFlowShortcutSections } from "./shortcuts";
import { getNodeFlowActiveTasks } from "./tasks-popover";
import { NODE_FLOW_IDEAS } from "./workbench-empty";

test("only the latest running and queued generation per project node appears in Tasks", () => {
  const doc = createNodeFlowDocument();
  const project = "00000000-0000-4000-8000-000000000001";
  for (const id of ["running", "queued", "done", "submitting"]) {
    doc.nodes.push(createNodeFlowNode("image", { x: 0, y: 0 }, { id, prompt: id }));
    const run = createNodeFlowRun(doc, id, project);
    doc.runs.push({
      ...run,
      status: id === "queued" ? "queued" : "running",
      taskId: crypto.randomUUID(),
    });
    if (id === "done" || id === "submitting")
      doc.runs.push({
        ...run,
        id: crypto.randomUUID(),
        status: id === "done" ? "failed" : "submitting",
      });
  }
  assert.deepEqual(
    getNodeFlowActiveTasks(doc).map(({ node }) => node.id),
    ["running", "queued"],
  );
});

test("the shortcut list follows the platform and matches the implemented keys", () => {
  for (const mac of [false, true]) {
    const rows = nodeFlowShortcutSections(mac).flatMap((section) => section.rows);
    const keys = (label: string) => rows.find((row) => row.label.endsWith(label))?.keys;
    assert.deepEqual(keys("editDuplicate"), [mac ? "⌘" : "Ctrl", "D"]);
    assert.deepEqual(keys("viewToggleAgent"), [mac ? "⌘" : "Ctrl", "/"]);
    assert.deepEqual(keys("toolHand"), ["H"]);
    assert.deepEqual(keys("editDeselect"), ["Esc"]);
    assert.equal(
      rows.some((row) => row.keys.includes(mac ? "Ctrl" : "⌘")),
      false,
    );
  }
});

test("shell labels exist in both languages without locale fallback", async () => {
  const keys = new Set(["media.text", "media.image", "media.audio", "media.video"]);
  for (const type of ["text", "image", "video", "audio"]) keys.add(`workbench.add.${type}`);
  for (const idea of NODE_FLOW_IDEAS)
    for (const field of ["title", "description", "prompt"])
      keys.add(`emptyCanvas.ideas.${idea}.${field}`);
  for (const file of [
    "workbench",
    "workbench-empty",
    "workbench-project-menu",
    "workbench-toolbar",
    "workbench-zoom",
    "tasks-popover",
    "timeline",
    "audio-panel",
    "playlist-node",
  ]) {
    const source = readFileSync(new URL(`./${file}.tsx`, import.meta.url), "utf8");
    for (const m of source.matchAll(
      /"((?:canvas:[\w.]+|(?:workbench|emptyCanvas|tasks|film|audio|timeline|playlist)\.[\w.]+))"/g,
    ))
      keys.add(m[1]!);
  }
  for (const section of nodeFlowShortcutSections(false)) {
    keys.add(section.heading);
    for (const row of section.rows) keys.add(row.label);
  }
  for (const [lng, nodeFlow, canvas] of [
    ["en", en, enCanvas],
    ["zh-CN", zh, zhCanvas],
  ] as const) {
    const i18n = createInstance();
    await i18n.init({
      lng,
      fallbackLng: false,
      defaultNS: "nodeFlow",
      ns: ["nodeFlow", "canvas"],
      resources: { [lng]: { nodeFlow, canvas } },
    });
    for (const key of keys)
      for (const count of [1, 2])
        assert.ok(i18n.exists(key, { count }), `${lng} missing ${key} (${count})`);
  }
});
