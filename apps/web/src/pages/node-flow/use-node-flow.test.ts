import assert from "node:assert/strict";
import test from "node:test";
import type { NodeFlowDocument, NodeFlowRunRecord } from "@repo/shared";
import fc from "fast-check";
import {
  beginNodeFlowRun,
  createNodeFlowNode,
  createNodeFlowRun,
  getNodeFlowRun,
  isNodeFlowRunActive,
} from "../../lib/node-flow.ts";
import { quoteNodeFlowRequest } from "../../lib/node-flow-quote";
import { nodeFlow as nodeFlowEn } from "../../locales/en/node-flow";
import { nodeFlow as nodeFlowZh } from "../../locales/zh-CN/node-flow";
import { useInputUploads } from "../../stores/use-input-uploads.ts";
import { ApiError, deferred, flush, projectId, setup } from "./use-node-flow-test-harness.ts";

function runningSubmission() {
  const document = structuredClone(setup().render().document);
  const taskId = crypto.randomUUID();
  const run: NodeFlowRunRecord = {
    ...createNodeFlowRun(document, "image", projectId),
    status: "running",
    taskId,
  };
  document.runs = [run];
  return { document, taskId };
}

function cancelTask(taskId: string, status: string) {
  return { id: taskId, projectId, status, results: [], errorMessage: null };
}

test("stale callbacks after conflict or unmount do not execute editor side effects", async () => {
  for (const stop of ["conflict", "unmount"] as const) {
    const harness = setup({
      persist: async () => {
        throw new ApiError("conflict", 409);
      },
    });
    const flow = harness.render();
    if (stop === "conflict") {
      flow.change((document) => ({ ...document, viewport: { ...document.viewport, x: 1 } }));
      await flow.save();
    } else {
      harness.unmount();
    }
    let updated = false;
    flow.change((document) => {
      updated = true;
      return { ...document, viewport: { ...document.viewport, x: 999 } };
    });
    assert.equal(updated, false, stop);
    assert.equal(harness.render().document.viewport.x, stop === "conflict" ? 1 : 0);
    assert.deepEqual(harness.submittedKeys, []);
  }
});

test("an identity check pauses edits and autosave without losing dirty work", async () => {
  const harness = setup({ autosave: true });
  const flow = harness.render();
  flow.change((doc) => ({ ...doc, viewport: { ...doc.viewport, x: 100 } }));
  harness.render();
  harness.render(true);
  harness.advance(1000);
  await flush();
  assert.equal(flow.updateTitle("Wrong account"), false);
  assert.equal(await flow.save(), false);
  assert.equal((await flow.run("image")).status, "blocked");
  assert.deepEqual(harness.events, []);
  assert.equal(harness.render().dirty, true);
  harness.advance(1000);
  await flush();
  assert.equal(harness.snapshots.length, 1);
  assert.equal(harness.snapshots[0].viewport.x, 100);
});

test("a check starting during the save barrier prevents a queued submission", async () => {
  const saved = deferred<void>();
  const harness = setup({ persist: () => saved.promise });
  const pending = harness.render().run("image");
  await flush();
  harness.render(true);
  saved.resolve();
  assert.equal((await pending).status, "blocked");
  assert.deepEqual(harness.submittedKeys, []);
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "unknown");
});

test("persists the frozen request and run key before allowing submission", async () => {
  const saved = deferred<void>();
  const harness = setup({ persist: () => saved.promise });
  const pending = harness.render().run("image");
  await flush();
  assert.equal(harness.snapshots.length, 1);
  const snapshot = harness.snapshots[0];
  assert.equal(snapshot.revision, 1);
  assert.equal(snapshot.runs[0]?.status, "submitting");
  assert.equal(snapshot.runs[0]?.request.kind, "image");
  assert.equal(snapshot.runs[0]?.request.input.prompt, "Create variations");
  assert.deepEqual(harness.submittedKeys, []);
  assert.equal(harness.render().busy, true);
  saved.resolve();
  await pending;
  await flush();
  assert.deepEqual(harness.submittedKeys, [snapshot.runs[0]?.id]);
  assert.ok(harness.events.indexOf("save") < harness.events.indexOf("submit"));
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "queued");
});

test("save failures and optimistic revision conflicts prevent paid submission", async () => {
  for (const error of [new Error("offline"), new ApiError("stale revision", 409)]) {
    const harness = setup({
      persist: async () => {
        throw error;
      },
    });
    const running = harness.render().run("image");
    await flush();
    for (const delay of [2600, 5100, 10100]) {
      harness.advance(delay);
      await flush();
    }
    await running;
    assert.deepEqual(harness.submittedKeys, []);
    assert.equal(harness.render().busy, false);
    assert.equal(harness.render().conflict, error instanceof ApiError);
    assert.equal(harness.render().dirty, true);
    assert.equal(
      harness.render().saveError,
      error instanceof ApiError ? "saveConflict" : "saveFailed",
    );
    assert.ok(
      getNodeFlowRun(harness.render().document, "image"),
      "Keep the frozen attempt available for recovery",
    );
    if (error instanceof ApiError) {
      const saves = harness.snapshots.length;
      await harness.render().run("image");
      assert.equal(harness.snapshots.length, saves);
      assert.deepEqual(harness.submittedKeys, []);
    }
  }
});

test("timeout recovery preserves the unknown key after a 429 and on the next click", async () => {
  let submissions = 0;
  const harness = setup({
    submit: async () => {
      submissions += 1;
      if (submissions === 1) throw new Error("network timeout");
      throw new ApiError("rate limited", 429);
    },
  });
  await harness.render().run("image");
  await flush();
  const original = getNodeFlowRun(harness.render().document, "image");
  assert.equal(original?.status, "unknown");
  assert.ok(original?.id);
  await harness.render().run("image");
  await flush();
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "unknown");
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.id, original.id);
  await harness.render().run("image");
  await flush();
  assert.deepEqual(harness.submittedKeys, [original.id, original.id, original.id]);
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "unknown");
  assert.equal(harness.events.filter((event) => event === "gate").length, 1);
  for (const snapshot of harness.snapshots) assert.equal(snapshot.runs[0]?.id, original.id);
});

test("first purchase interception preserves the draft without saving or submitting a run", async () => {
  const harness = setup({ gate: async () => true });
  await harness.render().run("image");
  await flush();
  assert.deepEqual(harness.events, ["gate"]);
  assert.deepEqual(harness.snapshots, []);
  assert.deepEqual(harness.submittedKeys, []);
  assert.equal(getNodeFlowRun(harness.render().document, "image"), undefined);
  assert.equal(harness.render().document.nodes[1].draft.prompt, "Create variations");
  assert.equal(harness.render().busy, false);
  assert.equal(harness.render().dirty, false);
});

test("per-node submission blocks duplicate submits and protects active owner while unrelated edits work", async () => {
  const gate = deferred<boolean>();
  const submitted = deferred<unknown>();
  const harness = setup({ gate: () => gate.promise, submit: () => submitted.promise });
  const delayedEdit = harness.render().edit;
  let edits = 0;
  const changeReference = (document: NodeFlowDocument) => {
    edits += 1;
    return {
      ...document,
      nodes: [...document.nodes, createNodeFlowNode("image", { x: 0, y: 600 })],
    };
  };
  const pending = harness.render().run("image");
  assert.deepEqual([...harness.render().submittingNodeIds], ["image"]);
  const duplicate = await harness.render().run("image");
  assert.equal(duplicate.status, "blocked");
  delayedEdit(changeReference);
  assert.equal(edits, 1);
  gate.resolve(false);
  await flush();
  assert.equal(harness.submittedKeys.length, 1);
  // Active submitting owner is protected against content edits while unrelated nodes still edit.
  delayedEdit((document) => ({
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === "image" ? { ...node, draft: { ...node.draft, prompt: "late-submit" } } : node,
    ),
  }));
  assert.equal(harness.render().document.nodes[1].draft.prompt, "Create variations");
  delayedEdit(changeReference);
  assert.equal(edits, 2);
  submitted.resolve({
    id: crypto.randomUUID(),
    projectId,
    status: "running",
    results: [],
    errorMessage: null,
  });
  await pending;
  await flush();
  assert.equal(harness.render().busy, false);
  assert.deepEqual([...harness.render().submittingNodeIds], []);
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "running");
  delayedEdit(changeReference);
  assert.equal(edits, 3);
  assert.equal(harness.render().document.nodes.length, 5);
  delayedEdit((document) => ({
    ...document,
    nodes: document.nodes.map((node) =>
      node.id === "image" ? { ...node, draft: { ...node.draft, prompt: "late" } } : node,
    ),
  }));
  assert.equal(harness.render().document.nodes[1].draft.prompt, "Create variations");
  const active = getNodeFlowRun(harness.render().document, "image");
  assert.equal(active?.status, "running");
  assert.equal(active.request.kind, "image");
  assert.equal(active.request.input.referenceImages?.[0], "https://img.berryon.ai/reference.png");
});

test("refresh resumes unknown submission with its persisted request despite upstream and draft changes", async () => {
  const seed = setup();
  const initial = seed.render().document;
  const attempt = createNodeFlowRun(initial, "image", projectId);
  const restored = beginNodeFlowRun(initial, attempt);
  restored.nodes[0].media = { id: "changed", url: "https://img.berryon.ai/changed.png" };
  restored.nodes[1].draft = {
    prompt: "Changed prompt",
    count: 1,
    image: { model: "seedream-5-lite", imageSize: "3K", aspectRatio: "1:1" },
  };
  const harness = setup({ initialDocument: restored });
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "unknown");
  await harness.render().run("image");
  await flush();
  assert.deepEqual(harness.submittedKeys, [attempt.id]);
  assert.deepEqual(harness.snapshots[0].runs[0].request, attempt.request);
  assert.deepEqual(harness.submittedInputs, [attempt.request.input]);
  assert.equal(harness.events.includes("gate"), false);
});

test("video refresh recovery reuses frozen frame roles, resolution, and key without recompiling or gating", async () => {
  const initial = setup().render().document;
  initial.nodes[1].media = { id: "end", url: "https://img.berryon.ai/end.png" };
  initial.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 800, y: 0 },
      {
        id: "video",
        prompt: "Move from the first frame to the last",
        video: {
          model: "seedance-2.0",
          mode: "start-end",
          duration: 8,
          aspectRatio: "9:16",
          resolution: "1080p",
        },
      },
    ),
  );
  initial.edges.push(
    { id: "start-video", source: "reference", target: "video", order: 0 },
    { id: "end-video", source: "image", target: "video", order: 1 },
  );
  const attempt = createNodeFlowRun(initial, "video", projectId);
  const frozenRequest = structuredClone(attempt.request);
  assert.equal(frozenRequest.kind, "video");
  if (frozenRequest.kind !== "video") throw new Error("Expected video request");
  assert.equal(frozenRequest.input.startImage, "https://img.berryon.ai/reference.png");
  assert.equal(frozenRequest.input.endImage, "https://img.berryon.ai/end.png");
  assert.equal(frozenRequest.input.resolution, "1080p");
  const restored = beginNodeFlowRun(initial, attempt);
  restored.nodes[0].media = { id: "new-start", url: "https://img.berryon.ai/new-start.png" };
  restored.nodes[1].media = { id: "new-end", url: "https://img.berryon.ai/new-end.png" };
  restored.nodes[2].draft = {
    prompt: "A different text-only draft",
    count: 1,
    video: {
      model: "seedance-2.5",
      mode: "text",
      duration: 30,
      aspectRatio: "1:1",
      resolution: "480p",
    },
  };
  let recompiled = 0;
  const harness = setup({
    initialDocument: JSON.parse(JSON.stringify(restored)),
    createRun: (...args) => {
      recompiled += 1;
      return createNodeFlowRun(...args);
    },
  });
  assert.equal(getNodeFlowRun(harness.render().document, "video")?.status, "unknown");
  await harness.render().run("video");
  await flush();
  assert.equal(recompiled, 0);
  assert.deepEqual(harness.submittedKeys, [attempt.id]);
  assert.deepEqual(harness.submittedInputs, [frozenRequest.input]);
  assert.deepEqual(harness.snapshots[0].runs[0].request, frozenRequest);
  assert.equal(harness.snapshots[0].runs[0].id, attempt.id);
  assert.equal(harness.events.includes("gate"), false);
  assert.deepEqual(harness.errors, []);
  assert.equal(getNodeFlowRun(harness.render().document, "video")?.status, "queued");
});

test("polling shares upload progress without saving it in the document", async () => {
  const { document, taskId } = runningSubmission();
  const harness = setup({
    initialDocument: document,
    statusTasks: [{ ...cancelTask(taskId, "running"), inputUploadPercent: 40 }],
  });
  await harness.poll();
  assert.equal(useInputUploads.getState().percents[taskId], 40);
  assert.equal(JSON.stringify(harness.render().document).includes("inputUploadPercent"), false);
  useInputUploads.setState({ percents: {} });
});

test("polling batches persisted tasks and associates reversed responses with their run owner", async () => {
  const seed = setup();
  const doc = seed.render().document;
  doc.nodes.push(createNodeFlowNode("image", { x: 800, y: 0 }, { id: "branch", prompt: "Branch" }));
  const first = {
    ...createNodeFlowRun(doc, "image", projectId),
    status: "running" as const,
    taskId: crypto.randomUUID(),
  };
  const second = {
    ...createNodeFlowRun(doc, "branch", projectId),
    status: "queued" as const,
    taskId: crypto.randomUUID(),
  };
  doc.runs = [first, second];
  const task = (run: { taskId: string }, name: string) => ({
    id: run.taskId,
    projectId,
    status: "succeeded",
    errorMessage: null,
    results: [
      {
        mediaId: crypto.randomUUID(),
        mediaType: "image",
        url: `https://img.berryon.ai/${name}.png`,
      },
    ],
  });
  const harness = setup({
    initialDocument: doc,
    statusTasks: [task(second, "second"), task(first, "first")],
  });
  await harness.poll();
  assert.deepEqual(Array.from(harness.polledIds[0]), [first.taskId, second.taskId]);
  const result = harness.render().document;
  assert.equal(
    result.nodes.find((node) => node.id === "image")?.media?.url,
    "https://img.berryon.ai/first.png",
  );
  assert.equal(
    result.nodes.find((node) => node.id === "branch")?.media?.url,
    "https://img.berryon.ai/second.png",
  );
  assert.equal(
    result.runs.every((run) => run.status === "succeeded"),
    true,
  );
});

test("title-only edits share the save queue and are flushed with the latest canvas snapshot", async () => {
  const harness = setup();
  const flow = harness.render();
  flow.updateTitle("Renamed canvas");
  assert.equal(harness.render().dirty, true);
  assert.equal(await harness.render().save(), true);
  assert.deepEqual(harness.savedTitles, ["Renamed canvas"]);
  assert.equal(harness.render().title, "Renamed canvas");
  assert.equal(harness.render().dirty, false);
});

test("title commits reject invalid project names and accept a clean same-name no-op", async () => {
  const harness = setup();
  assert.equal(harness.render().updateTitle("Test canvas"), true);
  for (const value of ["", "   ", " padded", "padded ", "x".repeat(101)]) {
    assert.equal(harness.render().updateTitle(value), false);
  }
  await flush();
  assert.equal(harness.render().title, "Test canvas");
  assert.equal(harness.render().dirty, false);
  assert.equal(harness.render().titleSaving, false);
  assert.deepEqual(harness.savedTitles, []);
  const valid = "x".repeat(100);
  assert.equal(harness.render().updateTitle(valid), true);
  assert.equal(harness.render().titleSaving, true);
  await flush();
  assert.deepEqual(harness.savedTitles, [valid]);
  assert.equal(harness.render().title, valid);
  assert.equal(harness.render().titleSaving, false);
});

test("queued title commits save immediately in order and an older completion cannot release the latest lock", async () => {
  const first = deferred<void>();
  const second = deferred<void>();
  let requests = 0;
  const harness = setup({ persist: () => (++requests === 1 ? first.promise : second.promise) });
  assert.equal(harness.render().updateTitle("First name"), true);
  await flush();
  assert.deepEqual(harness.savedTitles, ["First name"]);
  assert.equal(harness.render().updateTitle("Second name"), true);
  await flush();
  assert.deepEqual(harness.savedTitles, ["First name"]);
  first.resolve();
  await flush();
  assert.deepEqual(harness.savedTitles, ["First name", "Second name"]);
  assert.equal(harness.render().titleSaving, true);
  second.resolve();
  await flush();
  assert.equal(harness.render().titleSaving, false);
  assert.equal(harness.render().title, "Second name");
  assert.equal(harness.render().dirty, false);
});

test("a title commit shares an existing canvas save without marking the whole flow busy", async () => {
  const canvasSave = deferred<void>();
  const titleSave = deferred<void>();
  let requests = 0;
  const harness = setup({
    persist: () => (++requests === 1 ? canvasSave.promise : titleSave.promise),
  });
  harness
    .render()
    .change((document) => ({ ...document, viewport: { ...document.viewport, x: 25 } }));
  const pendingCanvas = harness.render().save();
  await flush();
  assert.equal(harness.render().titleSaving, false);
  assert.equal(harness.render().updateTitle("Queued rename"), true);
  assert.equal(harness.render().busy, false);
  assert.equal(harness.render().titleSaving, true);
  canvasSave.resolve();
  await pendingCanvas;
  await flush();
  assert.deepEqual(harness.savedTitles, [undefined, "Queued rename"]);
  assert.equal(harness.render().titleSaving, true);
  titleSave.resolve();
  await flush();
  assert.equal(harness.render().titleSaving, false);
  assert.equal(harness.snapshots.at(-1)?.viewport.x, 25);
});

test("failed rename returns to confirmed title without fake graph dirtiness and explicit retry preserves the attempt", async () => {
  let offline = true;
  const harness = setup({
    persist: async () => {
      if (offline) throw new Error("offline");
    },
  });
  assert.equal(harness.render().updateTitle("Unsynced title"), true);
  await flush();
  assert.equal(harness.render().titleSaving, false);
  assert.equal(harness.render().title, "Test canvas");
  assert.equal(harness.render().titleSaveOutcome?.value, "Unsynced title");
  assert.equal(harness.render().titleSaveOutcome?.confirmedTitle, "Test canvas");
  assert.equal(harness.render().titleSaveOutcome?.saved, false);
  assert.equal(harness.render().dirty, false);
  assert.equal(harness.render().persistFailed, false);
  assert.equal(harness.render().saveError, null);
  offline = false;
  assert.equal(harness.render().updateTitle("Unsynced title"), true);
  await flush();
  assert.deepEqual(harness.savedTitles, ["Unsynced title", "Unsynced title"]);
  assert.equal(harness.render().titleSaveOutcome?.saved, true);
  assert.equal(harness.render().title, "Unsynced title");
  assert.equal(harness.render().dirty, false);
  assert.equal(harness.render().saveError, null);
});

test("an older rejected rename cannot roll back or unlock a newer queued rename", async () => {
  const first = deferred<void>();
  const second = deferred<void>();
  let requests = 0;
  const harness = setup({ persist: () => (++requests === 1 ? first.promise : second.promise) });
  harness.render().updateTitle("Old attempt");
  await flush();
  harness.render().updateTitle("New attempt");
  first.reject(new Error("offline"));
  await flush();
  assert.equal(harness.render().title, "New attempt");
  assert.equal(harness.render().titleSaving, true);
  assert.equal(harness.render().titleSaveOutcome, null);
  second.resolve();
  await flush();
  assert.equal(harness.render().title, "New attempt");
  assert.equal(harness.render().titleSaving, false);
  assert.equal(harness.render().titleSaveOutcome?.saved, true);
});

test("rename failure restores the last successful queued snapshot rather than its initial or failed name", async () => {
  const first = deferred<void>();
  const second = deferred<void>();
  let requests = 0;
  const harness = setup({ persist: () => (++requests === 1 ? first.promise : second.promise) });
  harness.render().updateTitle("Confirmed next");
  await flush();
  harness.render().updateTitle("Failed later");
  first.resolve();
  await flush();
  second.reject(new Error("offline"));
  await flush();
  assert.deepEqual(harness.savedTitles, ["Confirmed next", "Failed later"]);
  assert.equal(harness.render().title, "Confirmed next");
  assert.equal(harness.render().titleSaveOutcome?.value, "Failed later");
  assert.equal(harness.render().titleSaveOutcome?.confirmedTitle, "Confirmed next");
  assert.equal(harness.render().titleSaving, false);
  assert.equal(harness.render().dirty, false);
});

test("explicit rename absorbs an untriggered node debounce even when its request fails slowly", async () => {
  const pending = deferred<void>();
  const harness = setup({ autosave: true, persist: () => pending.promise });
  harness.render().change((doc) => ({ ...doc, viewport: { ...doc.viewport, x: 1 } }));
  harness.render();
  harness.advance(699);
  harness.render().updateTitle("Failed rename");
  await flush();
  harness.advance(1000);
  await flush();
  pending.reject(new Error("offline"));
  await flush();
  harness.render();
  harness.advance(1000);
  await flush();
  assert.deepEqual(harness.savedTitles, ["Failed rename", undefined]);
  assert.equal(harness.render().title, "Test canvas");
  assert.equal(harness.render().dirty, true);
});

test("new node edits during a failed rename still save, using the confirmed title before the next snapshot", async () => {
  const pending = deferred<void>();
  let requests = 0;
  const harness = setup({
    autosave: true,
    persist: () => (++requests === 1 ? pending.promise : Promise.resolve()),
  });
  harness.render().updateTitle("Failed rename");
  await flush();
  harness.render().change((doc) => ({ ...doc, viewport: { ...doc.viewport, x: 75 } }));
  harness.render();
  harness.advance(700);
  await flush();
  assert.equal(harness.savedTitles.length, 1);
  pending.reject(new Error("offline"));
  await flush();
  assert.deepEqual(harness.savedTitles, ["Failed rename", undefined]);
  assert.equal(harness.snapshots.at(-1)?.viewport.x, 75);
  assert.equal(harness.render().title, "Test canvas");
  assert.equal(harness.render().titleSaveOutcome?.saved, false);
  assert.equal(harness.render().dirty, false);
});

test("canvas-only saves omit name to preserve concurrent renames while preserving loaded title", async () => {
  const harness = setup({ initialTitle: "  Legacy name  " });
  harness
    .render()
    .change((document) => ({ ...document, viewport: { ...document.viewport, y: 10 } }));
  assert.equal(await harness.render().save(), true);
  assert.deepEqual(harness.savedTitles, [undefined]);
  assert.equal(harness.render().title, "  Legacy name  ");
});

test("uncommitted editor text blocks route departure even when the saved graph is clean", () => {
  const harness = setup();
  const flow = harness.render();
  assert.equal(harness.blocksNavigation(), false);
  flow.onUncommittedDraftChange(true);
  assert.equal(harness.blocksNavigation(), true);
  flow.onUncommittedDraftChange(false);
  assert.equal(harness.blocksNavigation(), false);
});

test("a rejected text draft entered during departure saving prevents navigation", async () => {
  const saved = deferred<void>();
  const harness = setup({ persist: () => saved.promise });
  harness.render().updateTitle("Pending save");
  const cleanup = harness.depart();
  await flush();
  harness.render().onUncommittedDraftChange(true);
  saved.resolve();
  await flush();
  assert.equal(harness.render().dirty, false);
  assert.equal(harness.events.includes("proceed"), false);
  assert.equal(harness.events.includes("reset"), true);
  cleanup?.();
});

test("invalid image parameters stop before the purchase gate, persisted identity or paid submission", async () => {
  const initial = setup().render().document;
  initial.nodes[1].draft.image = { model: "seedream-5-lite", imageSize: "1K", aspectRatio: "1:1" };
  const harness = setup({ initialDocument: initial });
  await harness.render().run("image");
  await flush();
  assert.deepEqual(harness.events, ["error"]);
  assert.deepEqual(harness.snapshots, []);
  assert.deepEqual(harness.submittedKeys, []);
  assert.equal(harness.render().document.runs.length, 0);
});

test("rejected result edits preserve the document and report the reference error, not capacity", () => {
  const harness = setup();
  const initial = harness.render().document;
  for (const message of [
    "resultReferencesUnavailable",
    "clipboardMissingReferences",
    "unrecognized error",
  ]) {
    harness.render().edit(() => {
      throw new Error(message);
    });
    assert.equal(harness.render().document, initial);
    assert.equal(harness.render().dirty, false);
  }
  assert.deepEqual(harness.errors, [
    "resultReferencesUnavailable",
    "clipboardMissingReferences",
    "flowLimitReached",
  ]);
});

test("cancel applies the server-terminal cancelled task and refreshes the balance", async () => {
  const { document, taskId } = runningSubmission();
  const harness = setup({
    initialDocument: document,
    cancel: async () => ({ success: true, data: { tasks: [cancelTask(taskId, "cancelled")] } }),
  });
  assert.equal(await harness.render().cancel("image"), "cancelled");
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "cancelled");
  assert.deepEqual(
    harness.cancelRequests.map((ids) => Array.from(ids)),
    [[taskId]],
  );
  assert.deepEqual(
    harness.invalidatedQueries.map((key) => Array.from(key as string[])),
    [["user", "me"]],
  );
  assert.deepEqual(harness.infos, []);
  assert.deepEqual(harness.errors, []);
  assert.equal(harness.render().busy, false);
});

test("cancel requested keeps the run in flight without predicting a terminal state or refund", async () => {
  const { document, taskId } = runningSubmission();
  const harness = setup({
    initialDocument: document,
    cancel: async () => ({
      success: true,
      data: {
        tasks: [
          {
            ...cancelTask(taskId, "running"),
            cancellationRequestedAt: "2026-10-21T00:00:00.000Z",
          },
        ],
      },
    }),
  });
  assert.equal(await harness.render().cancel("image"), "requested");
  const requested = getNodeFlowRun(harness.render().document, "image");
  assert.equal(requested?.status, "running");
  // GN11: the server-confirmed marker is persisted so a reload keeps showing "cancelling".
  assert.equal(requested?.cancelRequestedAt, "2026-10-21T00:00:00.000Z");
  assert.deepEqual(harness.infos, ["cancelRequested"]);
  assert.deepEqual(harness.invalidatedQueries, []);
  assert.deepEqual(harness.errors, []);
});

test("cancel requested without a server timestamp persists a valid fallback marker", async () => {
  const { document, taskId } = runningSubmission();
  const harness = setup({
    initialDocument: document,
    cancel: async () => ({ success: true, data: { tasks: [cancelTask(taskId, "running")] } }),
  });
  assert.equal(await harness.render().cancel("image"), "requested");
  const marker = getNodeFlowRun(harness.render().document, "image")?.cancelRequestedAt;
  assert.equal(typeof marker, "string");
  assert.equal(Number.isNaN(Date.parse(marker!)), false);
  assert.deepEqual(harness.infos, ["cancelRequested"]);
});

test("cancel unavailable reports the server refusal instead of a fake success", async () => {
  const { document, taskId } = runningSubmission();
  const harness = setup({
    initialDocument: document,
    cancel: async () => ({ success: true, data: { tasks: [] } }),
  });
  assert.equal(await harness.render().cancel("image"), "unavailable");
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "running");
  assert.deepEqual(
    harness.cancelRequests.map((ids) => Array.from(ids)),
    [[taskId]],
  );
  assert.deepEqual(harness.infos, ["cancelUnavailable"]);
  assert.deepEqual(harness.invalidatedQueries, []);
  assert.deepEqual(harness.errors, []);
});

test("cancel request failures report cancelFailed and leave the run untouched", async () => {
  const { document } = runningSubmission();
  const failures = [
    async () => {
      throw new Error("offline");
    },
    async () => ({ success: false as const, error: { message: "cannot cancel" } }),
  ];
  for (const cancel of failures) {
    const harness = setup({ initialDocument: structuredClone(document), cancel });
    assert.equal(await harness.render().cancel("image"), "failed");
    assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "running");
    assert.deepEqual(harness.errors, ["cancelFailed"]);
    assert.deepEqual(harness.infos, []);
    assert.deepEqual(harness.invalidatedQueries, []);
    assert.equal(harness.render().busy, false);
  }
});

test("cancel without an owned task id stays local and never calls the cancel API", async () => {
  const harness = setup();
  assert.equal(await harness.render().cancel("image"), "unavailable");
  assert.deepEqual(harness.cancelRequests, []);
  assert.deepEqual(harness.infos, []);
  assert.deepEqual(harness.errors, []);
});

test("a hanging save times out as unconfirmed, keeps dirty state, and blocks paid submission", async () => {
  const harness = setup({
    persist: () => new Promise(() => {}),
    saveTimeoutMs: 5,
  });
  const running = harness.render().run("image");
  for (const retryDelay of [2600, 5100, 10100]) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    await flush();
    harness.advance(retryDelay);
  }
  await new Promise((resolve) => setTimeout(resolve, 20));
  await flush();
  harness.advance(10100);
  await running;
  await flush();
  assert.deepEqual(harness.submittedKeys, [], "no paid submit while the save is unconfirmed");
  assert.equal(harness.render().busy, false, "timeout releases the run lock");
  assert.equal(harness.render().dirty, true, "the unconfirmed save stays dirty for retry");
  assert.equal(harness.render().persistFailed, true);
  assert.equal(harness.render().conflict, false, "a timeout is unconfirmed, never a conflict");
  assert.equal(harness.render().saveError, "saveTimeout");
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "unknown");
  assert.deepEqual(
    new Set(harness.saveTimeoutRequests),
    new Set([20_000]),
    "the production save timeout is passed through unchanged",
  );
  assert.equal(harness.snapshots.length > 1, true, "the same attempt is retried, not abandoned");
});

test("fault feedback copy exists in both locales", () => {
  for (const locale of [nodeFlowEn, nodeFlowZh]) {
    for (const key of [
      "cancelRequested",
      "cancelUnavailable",
      "cancelFailed",
      "unknownRecoverHint",
      "saveTimeout",
    ] as const) {
      assert.equal(typeof (locale as Record<string, unknown>)[key], "string", key);
    }
  }
  // The composer behaviour itself is covered by composer DOM tests; this test only checks that
  // the user-facing fault copy exists in both locales.
});

test("runs on different nodes submit in parallel and poll each result to its own owner", async () => {
  const doc = structuredClone(setup().render().document);
  doc.nodes.push(createNodeFlowNode("image", { x: 800, y: 0 }, { id: "branch", prompt: "Branch" }));
  doc.edges.push({ id: "reference-branch", source: "reference", target: "branch" });
  const statusTasks: unknown[] = [];
  const harness = setup({ initialDocument: doc, statusTasks });
  await harness.render().run("image");
  await flush();
  const first = getNodeFlowRun(harness.render().document, "image")!;
  assert.equal(isNodeFlowRunActive(first), true);
  await harness.render().run("branch");
  await flush();
  const second = getNodeFlowRun(harness.render().document, "branch")!;
  assert.equal(isNodeFlowRunActive(second), true, "another node's active run must not block");
  assert.notEqual(first.id, second.id);
  assert.deepEqual(harness.submittedKeys, [first.id, second.id]);
  const task = (run: NodeFlowRunRecord, name: string) => ({
    id: run.taskId,
    projectId,
    status: "succeeded",
    errorMessage: null,
    results: [
      {
        mediaId: crypto.randomUUID(),
        mediaType: "image",
        url: `https://img.berryon.ai/${name}.png`,
      },
    ],
  });
  statusTasks.push(task(second, "branch"), task(first, "image"));
  await harness.poll();
  assert.deepEqual(harness.polledIds[0], [first.taskId, second.taskId]);
  const polled = harness.render().document;
  const mediaUrl = (id: string) => polled.nodes.find((node) => node.id === id)?.media?.url;
  assert.deepEqual(
    [mediaUrl("image"), mediaUrl("branch")],
    ["https://img.berryon.ai/image.png", "https://img.berryon.ai/branch.png"],
  );
});

test("an active run still blocks a duplicate submission on the same node", async () => {
  const harness = setup();
  await harness.render().run("image");
  await flush();
  const active = getNodeFlowRun(harness.render().document, "image")!;
  assert.equal(isNodeFlowRunActive(active), true);
  assert.deepEqual(harness.submittedKeys, [active.id]);
  await harness.render().run("image");
  await flush();
  assert.deepEqual(harness.submittedKeys, [active.id]);
  assert.equal(harness.render().document.runs.length, 1);
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.id, active.id);
});

test("hydrateClipDuration populates missing clip duration without marking the canvas dirty", async () => {
  const doc = structuredClone(setup().render().document);
  doc.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 300 },
      {
        id: "clip",
        media: { id: "vid-1", url: "https://img.berryon.ai/clip.mp4" },
      },
    ),
  );
  const harness = setup({ initialDocument: doc, autosave: true });
  assert.equal(harness.render().dirty, false);

  // Invalid durations and mismatched URLs are ignored
  harness.render().hydrateClipDuration("clip", "https://img.berryon.ai/other.mp4", 6.5);
  harness.render().hydrateClipDuration("clip", "https://img.berryon.ai/clip.mp4", 0);
  harness.render().hydrateClipDuration("clip", "https://img.berryon.ai/clip.mp4", Number.NaN);
  assert.equal(
    harness.render().document.nodes.find((node) => node.id === "clip")?.media?.duration,
    undefined,
  );

  // Valid duration updates the document in memory while keeping dirty === false and no autosave
  harness.render().hydrateClipDuration("clip", "https://img.berryon.ai/clip.mp4", 6.5);
  assert.equal(
    harness.render().document.nodes.find((node) => node.id === "clip")?.media?.duration,
    6.5,
  );
  assert.equal(harness.render().dirty, false);
  harness.advance(1000);
  await flush();
  assert.equal(harness.snapshots.length, 0);

  // Subsequent hydration calls do not overwrite an already-populated duration
  harness.render().hydrateClipDuration("clip", "https://img.berryon.ai/clip.mp4", 12);
  assert.equal(
    harness.render().document.nodes.find((node) => node.id === "clip")?.media?.duration,
    6.5,
  );
});

test("stopping during the serialized save prevents any POST and releases the submitting run", async () => {
  const saved = deferred<void>();
  const controller = new AbortController();
  const harness = setup({ persist: () => saved.promise });
  const running = harness.render().run("image", { signal: controller.signal });
  await flush();
  assert.equal(harness.snapshots.length, 1);
  controller.abort();
  saved.resolve();
  const outcome = await running;
  assert.deepEqual(harness.submittedKeys, []);
  assert.equal(outcome.status, "blocked");
  assert.equal(getNodeFlowRun(harness.render().document, "image")?.status, "cancelled");
});

test("a group input change while saving prevents dispatch", async () => {
  const saved = deferred<void>();
  let changed = false;
  const harness = setup({ persist: () => saved.promise });
  const running = harness.render().run("image", { check: () => (changed ? "changed" : null) });
  await flush();
  changed = true;
  saved.resolve();
  assert.equal((await running).errorCode, "changed");
  assert.deepEqual(harness.submittedKeys, []);
});

test("a price increase only retries the same key with the new cap after explicit confirmation", async () => {
  for (const accept of [false, true]) {
    let prompts = 0;
    let submissions = 0;
    const harness = setup({
      confirm: async () => {
        prompts++;
        return accept;
      },
      submit: async () => {
        if (++submissions === 1)
          throw new ApiError("price", 409, "QUOTE_CHANGED", { microUsd: 25 });
        return {
          id: crypto.randomUUID(),
          projectId,
          status: "queued",
          results: [],
          errorMessage: null,
        };
      },
    });
    const outcome = await harness.render().run("image", { approvedMicroUsd: 10 });
    assert.equal(prompts, 1);
    assert.equal(new Set(harness.submittedKeys).size, 1);
    assert.deepEqual(harness.submittedCaps, accept ? [10, 25] : [10]);
    assert.equal(outcome.status, accept ? "submitted" : "failed");
    assert.equal(
      getNodeFlowRun(harness.render().document, "image")?.status,
      accept ? "queued" : "failed",
    );
    if (!accept) assert.deepEqual(harness.errors, ["priceChanged"]);
  }
});

test("self-host only approves a zero balance charge, even with an explicit provider estimate", async () => {
  const estimate = quoteNodeFlowRequest(
    createNodeFlowRun(setup().render().document, "image", projectId).request,
  );
  for (const approvedMicroUsd of [undefined, estimate, estimate + 1]) {
    const harness = setup({ billingEnabled: false });
    const outcome = await harness.render().run("image", { approvedMicroUsd });
    assert.equal(outcome.status, "submitted");
    assert.deepEqual(harness.submittedCaps, [0]);
  }
});

test("self-host ignores obsolete price caps and never authorizes a balance debit", async () => {
  const harness = setup({ billingEnabled: false });
  const flow = harness.render();
  const approvedMicroUsd = quoteNodeFlowRequest(
    createNodeFlowRun(flow.document, "image", projectId).request,
  );
  flow.change((doc) => ({
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.id === "image" ? { ...node, draft: { ...node.draft, count: 4 } } : node,
    ),
  }));
  const outcome = await harness.render().run("image", { approvedMicroUsd });
  assert.equal(outcome.status, "submitted");
  assert.deepEqual(harness.submittedCaps, [0]);
});

test("a group reconfirmation persists and resubmits the rejected key only once", async () => {
  let submissions = 0;
  const harness = setup({
    submit: async () => {
      if (++submissions === 1) throw new ApiError("price", 409, "QUOTE_CHANGED", { microUsd: 25 });
      return {
        id: crypto.randomUUID(),
        projectId,
        status: "queued",
        results: [],
        errorMessage: null,
      };
    },
  });
  const check = () => null;
  const first = await harness.render().run("image", { check, approvedMicroUsd: 10 });
  assert.equal(first.errorCode, "QUOTE_CHANGED");
  assert.ok(first.runId);
  assert.deepEqual(harness.submittedCaps, [10]);
  const next = await harness
    .render()
    .run("image", { check, approvedMicroUsd: 25, requoteRunId: first.runId });
  assert.equal(next.status, "submitted");
  assert.deepEqual(harness.submittedCaps, [10, 25]);
  assert.deepEqual(harness.submittedKeys, [first.runId, first.runId]);
  assert.equal(harness.render().document.runs.length, 1);
});

function editIntent(approvedMicroUsd: number) {
  return {
    sourceId: "reference",
    title: "Edit",
    onInsert: () => {},
    request: {
      kind: "image-edit" as const,
      operation: "erase" as const,
      approvedMicroUsd,
      input: {
        projectId,
        imageData: "https://img.berryon.ai/reference.png",
        maskData: "https://img.berryon.ai/mask.png",
        prompt: "remove",
      },
    },
  };
}

test("an approved angle card freezes its cap and a new group attempt uses the group's ceiling", async () => {
  const imageEdit = {
    ...editIntent(42000),
    request: {
      kind: "image-edit" as const,
      operation: "angle" as const,
      approvedMicroUsd: 42000,
      input: {
        projectId,
        imageData: "https://img.berryon.ai/reference.png",
        horizontal: -90,
        vertical: -30,
        zoom: 5,
      },
    },
  };
  const first = setup();
  await first.render().run("angle", { imageEdit, approvedMicroUsd: 42000, check: () => null });
  assert.deepEqual(first.submittedInputs, [imageEdit.request]);
  assert.deepEqual(first.submittedCaps, [42000]);
  const doc = first.snapshots[0];
  doc.runs[0].status = "failed";
  const next = setup({ initialDocument: doc });
  await next.render().run("angle", { approvedMicroUsd: 40000, check: () => null });
  assert.deepEqual(next.submittedCaps, [40000]);
  assert.deepEqual(next.submittedInputs, [{ ...imageEdit.request, approvedMicroUsd: 40000 }]);
});

test("concurrent edit clicks and recovery after lost responses preserve one paid key and frozen cap", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.integer({ min: 2, max: 8 }),
      fc.integer({ min: 0, max: 999999 }),
      async (clicks, cap) => {
        const imageEdit = editIntent(cap);
        const first = setup({
          submit: async () => {
            throw new Error("lost response");
          },
        });
        const flow = first.render();
        await Promise.all(Array.from({ length: clicks }, () => flow.run("new", { imageEdit })));
        const saved = first.snapshots[0];
        const key = saved.runs[0].id;
        assert.deepEqual(first.submittedKeys, [key]);
        assert.equal(saved.runs[0].status, "submitting");
        assert.deepEqual(saved.runs[0].request, imageEdit.request);
        assert.ok(first.events.indexOf("save") < first.events.indexOf("submit"));
        saved.nodes[0].media!.url = "https://img.berryon.ai/replaced.png";
        const reopened = setup({ initialDocument: saved });
        const retry = reopened.render();
        await Promise.all(
          Array.from({ length: clicks }, () => retry.run("new", { approvedMicroUsd: cap + 1 })),
        );
        assert.deepEqual(reopened.submittedKeys, [key]);
        assert.deepEqual(reopened.submittedCaps, [cap]);
        assert.deepEqual(reopened.submittedInputs, [imageEdit.request]);
        const running = reopened.render().document;
        const polled = setup({
          initialDocument: running,
          statusTasks: [cancelTask(running.runs[0].taskId!, "failed")],
        });
        await polled.poll();
        const failed = polled.render().document.runs[0];
        assert.equal(failed.status, "failed");
        assert.ok(failed.error);
        await polled.render().run("new", { imageEdit: { retryId: key } });
        assert.deepEqual(polled.submittedInputs, [imageEdit.request]);
        assert.notEqual(polled.submittedKeys[0], key);
      },
    ),
    { numRuns: 15 },
  );
});

test("edit quote increase requires consent before persisting the new cap or replaying", async () => {
  for (const consent of [true, false]) {
    let count = 0;
    const harness = setup({
      confirm: async () => consent,
      submit: async () => {
        if (count++ === 0) throw new ApiError("price", 409, "QUOTE_CHANGED", { microUsd: 222 });
        return cancelTask(crypto.randomUUID(), "queued");
      },
    });
    await harness.render().run("new", { imageEdit: editIntent(123) });
    assert.deepEqual(harness.submittedCaps, consent ? [123, 222] : [123]);
    assert.equal(new Set(harness.submittedKeys).size, 1);
    const run = harness.render().document.runs[0];
    assert.equal(run.request.kind, "image-edit");
    assert.equal(run.request.approvedMicroUsd, consent ? 222 : 123);
    if (consent)
      assert.ok(
        harness.snapshots.some(
          (doc) =>
            doc.runs[0].status === "submitting" &&
            doc.runs[0].request.kind === "image-edit" &&
            doc.runs[0].request.approvedMicroUsd === 222,
        ),
      );
    else {
      assert.equal(run.status, "failed");
      await harness.render().run("new", { imageEdit: { retryId: run.id } });
      assert.deepEqual(harness.submittedKeys, [run.id, run.id]);
    }
  }
});

test("purchase gate and a changed source both block an edit before insertion or charge", async () => {
  for (const change of [true, false]) {
    const gate = deferred<boolean>();
    const harness = setup({ gate: () => gate.promise });
    const flow = harness.render();
    const pending = flow.run("new", { imageEdit: editIntent(123) });
    await flush();
    if (change)
      flow.edit((doc) => ({
        ...doc,
        nodes: doc.nodes.map((node) => (node.id === "reference" ? { ...node, media: null } : node)),
      }));
    gate.resolve(!change);
    assert.equal((await pending).runId, undefined);
    assert.equal(harness.render().document.nodes.length, 2);
    assert.deepEqual(harness.submittedKeys, []);
  }
});

test("cancelled edit retains its source and mask for an explicit retry", async () => {
  const harness = setup({
    cancel: async ([id]) => ({ success: true, data: { tasks: [cancelTask(id, "cancelled")] } }),
  });
  const imageEdit = editIntent(123);
  await harness.render().run("new", { imageEdit });
  assert.equal(await harness.render().cancel("new"), "cancelled");
  const doc = harness.render().document;
  assert.equal(doc.runs[0].status, "cancelled");
  assert.deepEqual(doc.runs[0].request, imageEdit.request);
  assert.equal(doc.nodes[0].media?.url, imageEdit.request.input.imageData);
  const reopened = setup({ initialDocument: doc });
  await reopened.render().run("new", { imageEdit: { retryId: doc.runs[0].id } });
  assert.deepEqual(reopened.submittedInputs, [imageEdit.request]);
});

test("two tabs recover the same extension key after a lost response", async () => {
  const initialDocument = structuredClone(setup().render().document);
  const videoUrl = "https://cdn.berryon.ai/source.mp4";
  initialDocument.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      { id: "clip", media: { url: videoUrl, id: "clip" } },
    ),
  );
  const first = setup({
    initialDocument,
    submit: async () => {
      throw new Error("lost response");
    },
  });
  const request = {
    kind: "video-edit",
    approvedMicroUsd: 960000,
    input: {
      projectId,
      videoUrl,
      inputWidth: 640,
      inputHeight: 360,
      frames: 120,
      inputDuration: 5,
      prompt: "Continue",
      model: "happywan",
      tool: "extend",
      seconds: 3,
      resolution: "720p",
    },
  } as const;
  const intent = { sourceId: "clip", title: "Extend", request, onInsert: () => {} };
  const flow = first.render();
  await Promise.all([1, 2].map(() => flow.run("extended", { imageEdit: intent })));
  assert.equal(first.submittedKeys.length, 1);
  for (const tab of [1, 2]) {
    const reopened = setup({ initialDocument: structuredClone(first.snapshots[0]) });
    await reopened.render().run("extended", { approvedMicroUsd: tab });
    assert.deepEqual(reopened.submittedCaps, [960000]);
    assert.deepEqual(reopened.submittedKeys, first.submittedKeys);
    assert.deepEqual(reopened.submittedInputs, [request]);
  }
});
