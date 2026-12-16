import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { createInstance } from "i18next";
import { createNodeFlowNode, createNodeFlowRun } from "@/lib/node-flow";
import { nodeFlow as en } from "@/locales/en/node-flow";
import { nodeFlow as zh } from "@/locales/zh-CN/node-flow";
import { formatNodeFlowFilmDuration } from "./film-dock";
import { nodeFlowShortcutSections } from "./shortcuts";
import { getNodeFlowActiveTasks } from "./tasks-popover";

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

test("film duration rounds once and carries into minutes and hours", () => {
  assert.deepEqual([0, 42, 59.8, 3909].map(formatNodeFlowFilmDuration), [
    "0:00",
    "0:42",
    "1:00",
    "1:05:09",
  ]);
});

test("the shortcut list follows the platform and distinguishes pan from duplicate", () => {
  for (const mac of [false, true]) {
    const rows = nodeFlowShortcutSections(mac).flatMap((section) => section.rows);
    const keys = (label: string) => rows.find((row) => row.label === label)?.keys;
    assert.deepEqual(keys("duplicate"), [mac ? "⌘" : "Ctrl", "D"]);
    assert.deepEqual(keys("keyboardPan"), ["Space", "mouse"]);
    assert.deepEqual(keys("deselect"), ["Esc"]);
    assert.deepEqual(keys("videoMute"), ["M"]);
    assert.equal(
      rows.some((row) => row.keys.includes(mac ? "Ctrl" : "⌘")),
      false,
    );
  }
});

test("chrome labels, including plural forms and shortcut rows, exist without locale fallback", async () => {
  const keys = new Set([
    "media.text",
    "media.image",
    "media.audio",
    "media.video",
    "playlist.clips",
    "playlist.clipReplaced",
    "saving",
    "saved",
    "workbench.history",
    "workbench.assets",
  ]);
  for (const file of [
    "workbench",
    "tasks-popover",
    "film-dock",
    "storyboard",
    "save-status",
    "shortcuts",
    "timeline",
    "consistency",
    "audio-panel",
    "playlist-node",
  ]) {
    const source = readFileSync(new URL(`./${file}.tsx`, import.meta.url), "utf8");
    for (const m of source.matchAll(
      /"((?:workbench|tasks|film|storyboard|storyboardEdit|audio|timeline|consistency|persist|shortcuts|playlist)\.[\w.]+)"/g,
    ))
      keys.add(m[1]!);
  }
  for (const section of nodeFlowShortcutSections(false)) {
    keys.add(`shortcuts.${section.heading}`);
    if (section.note) keys.add(`shortcuts.${section.note}`);
    for (const row of section.rows) keys.add(`shortcuts.${row.label}`);
  }
  for (const [lng, labels] of [
    ["en", en],
    ["zh-CN", zh],
  ] as const) {
    const i18n = createInstance();
    await i18n.init({ lng, fallbackLng: false, resources: { [lng]: { translation: labels } } });
    for (const key of keys)
      for (const count of [1, 2])
        assert.ok(i18n.exists(key, { count }), `${lng} missing ${key} (${count})`);
    assert.deepEqual(
      [
        labels.timeline.title,
        labels.film.title,
        labels.timeline.export,
        labels.audio.title,
        labels.workbench.assets,
        labels.workbench.history,
      ],
      lng === "en"
        ? ["Timeline", "Film", "Export film", "Voiceover", "Assets", "History"]
        : ["时间轴", "成片", "导出成片", "配音", "素材库", "历史"],
    );
  }
  assert.deepEqual(
    [zh.media.text, zh.media.audio, zh.media.image, zh.media.video, zh.shortcuts.search],
    ["文本", "音频", "图片", "视频", "搜索节点"],
  );
});
