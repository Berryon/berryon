import assert from "node:assert/strict";
import test, { after } from "node:test";
import {
  createNodeFlowDocument,
  type NodeFlowDocument,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { beginNodeFlowRun, createNodeFlowNode, createNodeFlowRun } = await import("@/lib/node-flow");
const { NodeFlowTimeline } = await import("./timeline");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

interface UploadedAudio {
  url: string;
  name: string;
}

/** One shot with no media so the timeline plan always exposes its voiceover control. */
function baseDocument(): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "shot",
        title: "Before upload",
        prompt: "A quiet street",
        video: {
          model: "veo-3.1-fast-generate-preview",
          mode: "text",
          duration: 4,
          aspectRatio: "16:9",
        },
      },
    ),
  );
  return document;
}

function chooseFile(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  fireEvent.change(input);
}

function openPanel() {
  fireEvent.click(window.document.querySelector("[data-timeline-trigger]") as Element);
}

/**
 * Regression for the second examiner's P1 upload race: a pending music/voiceover upload must
 * patch the LATEST document, so edits (or a newly started run) made while it was in flight survive.
 */
async function runUploadScenario(
  target: "music" | "voiceover",
  mutation: "graph-edit" | "new-run",
) {
  let current = baseDocument();
  let resolveUpload!: (value: UploadedAudio) => void;
  let runId: string | null = null;
  const onUploadAudio = () =>
    new Promise<UploadedAudio>((resolve) => {
      resolveUpload = resolve;
    });
  const onChange = (next: NodeFlowDocument) => {
    current = next;
  };
  const element = () =>
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowTimeline, {
        document: current,
        onChange,
        onUploadAudio,
      } as never),
    );
  const view = render(element());
  openPanel();
  const selector =
    target === "music"
      ? "[data-timeline-music-upload-input]"
      : "[data-timeline-voiceover-upload-input]";
  const input = view.container.querySelector(selector) as HTMLInputElement | null;
  assert.ok(input, `${target} upload input missing`);
  await act(async () => {
    chooseFile(input, new File(["audio-bytes"], "local.wav", { type: "audio/wav" }));
  });
  assert.equal(typeof resolveUpload, "function", `${target} upload did not start`);

  if (mutation === "graph-edit") {
    current = {
      ...current,
      nodes: [
        { ...current.nodes[0], title: "Edited while upload pending", position: { x: 400, y: 300 } },
        createNodeFlowNode(
          "text",
          { x: 100, y: 100 },
          { id: "added-during-upload", title: "Keep me" },
        ),
      ],
    };
  } else {
    const run = createNodeFlowRun(current, "shot", "00000000-0000-4000-8000-000000000001");
    runId = run.id;
    current = beginNodeFlowRun(current, run);
    assert.equal(current.runs.length, 1);
  }
  assert.equal(nodeFlowDocumentSchema.safeParse(current).success, true);
  // The canvas re-renders with the newer document while the old upload promise is still pending.
  view.rerender(element());
  await act(async () => {
    resolveUpload({ url: "https://img.berryon.art/fake-upload.wav", name: "Fake upload" });
  });
  assert.equal(nodeFlowDocumentSchema.safeParse(current).success, true, "final document invalid");

  const uploadedUrl =
    target === "music"
      ? current.timeline?.audio?.musicUrl
      : current.timeline?.shots?.[0]?.voiceoverUrl;
  assert.equal(uploadedUrl, "https://img.berryon.art/fake-upload.wav");
  if (mutation === "graph-edit") {
    assert.equal(current.nodes[0]?.title, "Edited while upload pending");
    assert.deepEqual(current.nodes[0]?.position, { x: 400, y: 300 });
    assert.ok(current.nodes.some((node) => node.id === "added-during-upload"));
  } else {
    assert.equal(current.runs.length, 1);
    assert.equal(current.runs[0]?.id, runId);
  }
  view.unmount();
  cleanup();
}

test("pending music upload patches the latest document instead of reverting edits", async () => {
  await runUploadScenario("music", "graph-edit");
});

test("pending voiceover upload patches the latest document instead of reverting edits", async () => {
  await runUploadScenario("voiceover", "graph-edit");
});

test("music upload attaches while a run starts during the upload", async () => {
  await runUploadScenario("music", "new-run");
});

test("voiceover upload attaches while a run starts during the upload", async () => {
  await runUploadScenario("voiceover", "new-run");
});

/**
 * Host parity helper: a canvas owner that only accepts whole documents (legacy value API) and the
 * production-like owner that exposes a functional commit entry (`onCommit`, like editor.commit).
 */
function renderValueHost(props: Record<string, unknown> = {}) {
  const state = {
    current: baseDocument(),
    commits: 0,
    accepted: [] as NodeFlowDocument[],
  };
  function Host() {
    const [document, setDocument] = React.useState(state.current);
    state.current = document;
    return React.createElement(NodeFlowTimeline, {
      document,
      onChange: (next: NodeFlowDocument) => {
        state.commits += 1;
        state.accepted.push(next);
        setDocument(next);
        return true;
      },
      ...props,
    } as never);
  }
  const view = render(React.createElement(I18nextProvider, { i18n }, React.createElement(Host)));
  openPanel();
  return { view, state };
}

/** Upload sink resolving each target through a stored resolver (mirrors slow real uploads). */
function deferredUploads() {
  const resolvers: Record<string, (value: UploadedAudio) => void> = {};
  const onUploadAudio = (_file: File, target: { kind: string }) =>
    new Promise<UploadedAudio>((resolve) => {
      resolvers[target.kind] = resolve;
    });
  return { resolvers, onUploadAudio };
}

function uploadInput(container: HTMLElement, kind: "music" | "voiceover") {
  const selector =
    kind === "music"
      ? "[data-timeline-music-upload-input]"
      : "[data-timeline-voiceover-upload-input]";
  const input = container.querySelector(selector) as HTMLInputElement | null;
  assert.ok(input, `${kind} upload input missing`);
  return input;
}

test("music and voiceover finishing in the same tick both bind (value-only host)", async () => {
  const uploads = deferredUploads();
  const { view, state } = renderValueHost({ onUploadAudio: uploads.onUploadAudio });
  await act(async () => {
    chooseFile(
      uploadInput(view.container, "music"),
      new File(["m"], "m.wav", { type: "audio/wav" }),
    );
    chooseFile(
      uploadInput(view.container, "voiceover"),
      new File(["v"], "v.wav", { type: "audio/wav" }),
    );
  });
  assert.equal(typeof uploads.resolvers.music, "function");
  assert.equal(typeof uploads.resolvers.voiceover, "function");
  await act(async () => {
    uploads.resolvers.music?.({ url: "https://img.berryon.art/music.wav", name: "Music" });
    uploads.resolvers.voiceover?.({ url: "https://img.berryon.art/voice.wav", name: "Voice" });
  });
  assert.equal(state.commits, 2, "both completions are committed");
  assert.equal(state.current.timeline?.audio?.musicUrl, "https://img.berryon.art/music.wav");
  assert.equal(
    state.current.timeline?.shots?.[0]?.voiceoverUrl,
    "https://img.berryon.art/voice.wav",
  );
  assert.equal(nodeFlowDocumentSchema.safeParse(state.current).success, true);
  view.unmount();
  cleanup();
});

test("music and voiceover both bind through the owner-side functional commit", async () => {
  const uploads = deferredUploads();
  const state = { current: baseDocument(), commits: 0 };
  function Host() {
    const [document, setDocument] = React.useState(state.current);
    state.current = document;
    return React.createElement(NodeFlowTimeline, {
      document,
      onChange: (next: NodeFlowDocument) => {
        state.commits += 1;
        setDocument(next);
        return true;
      },
      onCommit: (update: (current: NodeFlowDocument) => NodeFlowDocument) => {
        const next = update(state.current);
        if (next === state.current) return false;
        state.commits += 1;
        setDocument(next);
        return true;
      },
      onUploadAudio: uploads.onUploadAudio,
    } as never);
  }
  const view = render(React.createElement(I18nextProvider, { i18n }, React.createElement(Host)));
  openPanel();
  await act(async () => {
    chooseFile(
      uploadInput(view.container, "music"),
      new File(["m"], "m.wav", { type: "audio/wav" }),
    );
    chooseFile(
      uploadInput(view.container, "voiceover"),
      new File(["v"], "v.wav", { type: "audio/wav" }),
    );
  });
  await act(async () => {
    uploads.resolvers.music?.({ url: "https://img.berryon.art/music.wav", name: "Music" });
    uploads.resolvers.voiceover?.({ url: "https://img.berryon.art/voice.wav", name: "Voice" });
  });
  assert.equal(state.commits, 2);
  assert.equal(state.current.timeline?.audio?.musicUrl, "https://img.berryon.art/music.wav");
  assert.equal(
    state.current.timeline?.shots?.[0]?.voiceoverUrl,
    "https://img.berryon.art/voice.wav",
  );
  view.unmount();
  cleanup();
});

test("upload completion uses the commit entry from the latest render after busy clears", async () => {
  const calls: Array<{ capturedBusy: boolean }> = [];
  let releaseBusy!: () => void;
  let resolveUpload!: (value: UploadedAudio) => void;
  function Host() {
    const [document, setDocument] = React.useState(baseDocument());
    const [busy, setBusy] = React.useState(true);
    releaseBusy = () => setBusy(false);
    return React.createElement(NodeFlowTimeline, {
      document,
      onChange: (next: NodeFlowDocument) => {
        calls.push({ capturedBusy: busy });
        if (busy) return false;
        setDocument(next);
        return true;
      },
      onUploadAudio: () => new Promise<UploadedAudio>((resolve) => (resolveUpload = resolve)),
    } as never);
  }
  const view = render(React.createElement(I18nextProvider, { i18n }, React.createElement(Host)));
  openPanel();
  await act(async () => {
    chooseFile(
      uploadInput(view.container, "music"),
      new File(["m"], "m.wav", { type: "audio/wav" }),
    );
  });
  assert.equal(typeof resolveUpload, "function", "upload did not start");
  // The canvas owner leaves its busy guard before the upload finishes.
  await act(async () => {
    releaseBusy();
  });
  await act(async () => {
    resolveUpload({ url: "https://img.berryon.art/music.wav", name: "Music" });
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.equal(view.container.querySelector("[data-timeline-music-upload-error]"), null);
  assert.equal(calls.length, 1, "one retry-free commit using the latest entry");
  assert.equal(calls[0]?.capturedBusy, false);
  view.unmount();
  cleanup();
});

test("onCommit retries observe the latest owner entry once busy clears", async () => {
  const calls: Array<{ capturedBusy: boolean }> = [];
  let releaseBusy!: () => void;
  let resolveUpload!: (value: UploadedAudio) => void;
  const state = { current: baseDocument() };
  function Host() {
    const [document, setDocument] = React.useState(state.current);
    const [busy, setBusy] = React.useState(true);
    state.current = document;
    releaseBusy = () => setBusy(false);
    return React.createElement(NodeFlowTimeline, {
      document,
      onChange: (next: NodeFlowDocument) => {
        if (busy) return false;
        state.current = next;
        setDocument(next);
        return true;
      },
      onCommit: (update: (current: NodeFlowDocument) => NodeFlowDocument) => {
        calls.push({ capturedBusy: busy });
        if (busy) return false;
        const next = update(state.current);
        state.current = next;
        setDocument(next);
        return true;
      },
      onUploadAudio: () => new Promise<UploadedAudio>((resolve) => (resolveUpload = resolve)),
    } as never);
  }
  const view = render(React.createElement(I18nextProvider, { i18n }, React.createElement(Host)));
  openPanel();
  await act(async () => {
    chooseFile(
      uploadInput(view.container, "music"),
      new File(["m"], "m.wav", { type: "audio/wav" }),
    );
  });
  await act(async () => {
    releaseBusy();
  });
  await act(async () => {
    resolveUpload({ url: "https://img.berryon.art/music.wav", name: "Music" });
    await new Promise((resolve) => setTimeout(resolve, 60));
  });
  assert.equal(view.container.querySelector("[data-timeline-music-upload-error]"), null);
  assert.equal(calls.length, 1, "owner-side commit succeeds on the first attempt");
  assert.equal(calls[0]?.capturedBusy, false);
  assert.equal(state.current.timeline?.audio?.musicUrl, "https://img.berryon.art/music.wav");
  view.unmount();
  cleanup();
});

after(() => {
  cleanup();
  dom.restore();
});
