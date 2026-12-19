import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, setActivePricingTariffs } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode, getNodeFlowRun } from "@/lib/node-flow";
import {
  createNodeFlowBatchQueue,
  parseNodeFlowBatchQueueState,
} from "@/lib/node-flow-batch-queue";
import { deferred, flush, projectId, setup } from "@/pages/node-flow/use-node-flow-test-harness";

const dom = installDomTestGlobals();
const { act, render, fireEvent, cleanup, waitFor } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { DialogsProvider } = await import("@/components/common/dialogs");
const { nodeFlow } = await import("@/locales/en/node-flow");
const { NodeFlowBatchQueue } = await import("./batch-queue");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { nodeFlow, common: { cancel: "Cancel" } } } });
afterEach(cleanup);
after(() => dom.restore());

test("paid batch requires explicit confirmation and submits the displayed cap for the selected shot", async () => {
  const doc = createNodeFlowDocument();
  doc.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "done",
        title: "Done",
        prompt: "finished",
        media: { id: "clip", url: "https://cdn.example.com/clip.mp4", duration: 2 },
      },
    ),
  );
  doc.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 400, y: 0 },
      {
        id: "new",
        title: "New",
        prompt: "move",
        video: {
          model: "happywan",
          duration: 4,
          resolution: "1080p",
          aspectRatio: "16:9",
          mode: "reference",
          audio: true,
        },
      },
    ),
  );
  doc.edges.push({ id: "edge", source: "done", target: "new" });
  const submissions: unknown[] = [];
  const view = render(
    <I18nextProvider i18n={i18n}>
      <DialogsProvider>
        <NodeFlowBatchQueue
          container={document.body}
          document={doc}
          projectId="test"
          open
          runNode={async (id, approval) => {
            submissions.push([id, approval?.approvedMicroUsd]);
          }}
        />
      </DialogsProvider>
    </I18nextProvider>,
  );
  assert.equal((view.getByLabelText("Done") as HTMLInputElement).checked, false);
  assert.equal((view.getByLabelText("New") as HTMLInputElement).checked, true);
  const start = view.getByRole("button", { name: /Start batch.*1.440/ });
  fireEvent.click(start);
  assert.deepEqual(submissions, []);
  fireEvent.click(view.getByText("Cancel"));
  await waitFor(() => assert.equal(view.queryByRole("alertdialog"), null));
  assert.deepEqual(submissions, []);
  fireEvent.click(start);
  fireEvent.click(await view.findByRole("button", { name: "Start batch" }));
  await waitFor(() => assert.deepEqual(submissions, [["new", 1440000]]));
});

test("an open batch reprices an unchanged document and freezes the new cap on confirmation", async () => {
  const doc = createNodeFlowDocument();
  doc.nodes.push(
    createNodeFlowNode(
      "video",
      { x: 0, y: 0 },
      {
        id: "shot",
        prompt: "move",
        video: {
          model: "happywan",
          mode: "text",
          resolution: "480p",
          duration: 2,
          aspectRatio: "16:9",
        },
      },
    ),
  );
  const submissions: unknown[] = [];
  const view = render(
    <I18nextProvider i18n={i18n}>
      <DialogsProvider>
        <NodeFlowBatchQueue
          container={document.body}
          document={doc}
          projectId="tariff-change"
          open
          runNode={async (_, approval) => {
            submissions.push(approval?.approvedMicroUsd);
          }}
        />
      </DialogsProvider>
    </I18nextProvider>,
  );
  try {
    assert.ok(view.getByRole("button", { name: /Start batch.*0.120/ }));
    act(() =>
      setActivePricingTariffs({
        schemaVersion: 1,
        revision: "tariff-1",
        updatedAt: new Date().toISOString(),
        markupRate: 0.5,
        profiles: {},
      }),
    );
    fireEvent.click(view.getByRole("button", { name: /Start batch.*0.150/ }));
    await view.findByText(/Generate 1 shot.*0.150/);
    fireEvent.click(view.getByRole("button", { name: "Start batch" }));
    await waitFor(() => assert.deepEqual(submissions, [150_000]));
  } finally {
    view.unmount();
    setActivePricingTariffs(null);
  }
});

test("an unpriced v1 queue is discarded once for just the mounted project", async (context) => {
  const { toast } = await import("sonner");
  const notices = context.mock.method(toast, "info", () => 0);
  const storage = window.localStorage;
  const key = "node-flow-batch-queue:v1:legacy";
  const other = "node-flow-batch-queue:v1:other";
  storage.setItem(key, "{}");
  storage.setItem(other, "{}");
  const mount = () =>
    render(
      <I18nextProvider i18n={i18n}>
        <DialogsProvider>
          <NodeFlowBatchQueue
            container={document.body}
            document={createNodeFlowDocument()}
            projectId="legacy"
            open={false}
            runNode={async () => {}}
          />
        </DialogsProvider>
      </I18nextProvider>,
    );
  mount().unmount();
  mount();
  assert.equal(storage.getItem(key), null);
  assert.equal(storage.getItem(other), "{}");
  storage.removeItem(other);
  assert.equal(notices.mock.callCount(), 1);
  assert.equal(notices.mock.calls[0].arguments[0], nodeFlow.batch.unconfirmedQueue);
});

test("a duration change during confirmation reopens the batch with the revised total", async (context) => {
  const { toast } = await import("sonner");
  const notices = context.mock.method(toast, "info", () => 0);
  const doc = createNodeFlowDocument();
  const shot = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "shot",
      prompt: "move",
      video: {
        model: "happywan",
        mode: "text",
        resolution: "480p",
        duration: 2,
        aspectRatio: "16:9",
      },
    },
  );
  doc.nodes.push(shot);
  const submissions: unknown[] = [];
  const view = render(
    <I18nextProvider i18n={i18n}>
      <DialogsProvider>
        <NodeFlowBatchQueue
          container={document.body}
          document={doc}
          readDocument={() => doc}
          projectId="requote"
          open
          runNode={async (_, approval) => {
            submissions.push(approval?.approvedMicroUsd);
          }}
        />
      </DialogsProvider>
    </I18nextProvider>,
  );
  fireEvent.click(view.getByRole("button", { name: /Start batch.*0.120/ }));
  shot.draft.video!.duration = 4;
  fireEvent.click(await view.findByRole("button", { name: "Start batch" }));
  await view.findByText(/Generate 1 shot.*0.240/);
  assert.equal(notices.mock.callCount(), 1);
  assert.deepEqual(submissions, []);
  fireEvent.click(view.getByRole("button", { name: "Start batch" }));
  await waitFor(() => assert.deepEqual(submissions, [240_000]));
});
for (const action of ["clear before POST", "close popover", "clear after POST"] as const) {
  test(`batch: ${action} with a submission in flight`, async () => {
    const doc = createNodeFlowDocument();
    doc.nodes.push(
      createNodeFlowNode(
        "video",
        { x: 0, y: 0 },
        {
          id: "shot",
          prompt: "move",
          video: {
            model: "happywan",
            mode: "text",
            resolution: "480p",
            duration: 2,
            aspectRatio: "16:9",
          },
        },
      ),
    );
    const saved = deferred<void>();
    const response = deferred<unknown>();
    const harness = setup({
      initialDocument: doc,
      persist: () => saved.promise,
      submit: () => response.promise,
    });
    const flow = harness.render();
    let pending: ReturnType<typeof flow.run> | undefined;
    const queue = (open: boolean) => (
      <I18nextProvider i18n={i18n}>
        <DialogsProvider>
          <NodeFlowBatchQueue
            container={document.body}
            document={doc}
            projectId={action}
            open={open}
            runNode={(id, approval) => (pending = flow.run(id, approval))}
          />
        </DialogsProvider>
      </I18nextProvider>
    );
    const view = render(queue(true));
    fireEvent.click(view.getByRole("button", { name: /Start batch.*0.120/ }));
    fireEvent.click(await view.findByRole("button", { name: "Start batch" }));
    await waitFor(() => assert.equal(harness.snapshots.length, 1));

    const clear = () => fireEvent.click(view.getByRole("button", { name: nodeFlow.batch.clear }));
    if (action === "clear after POST") {
      saved.resolve();
      await waitFor(() => assert.equal(harness.submittedKeys.length, 1));
    }
    if (action === "close popover") view.rerender(queue(false));
    else clear();

    await act(async () => {
      saved.resolve();
      response.resolve({
        id: "accepted-task",
        projectId,
        status: "queued",
        results: [],
        errorMessage: null,
      });
      await pending;
    });
    const run = getNodeFlowRun(harness.render().document, "shot");
    const key = `node-flow-batch-queue:v2:${action}`;
    if (action === "clear before POST") {
      assert.deepEqual(harness.submittedKeys, []);
      assert.equal(run?.status, "cancelled");
      view.unmount();
      render(queue(true));
    } else {
      assert.deepEqual(harness.submittedCaps, [120_000]);
      assert.equal(run?.taskId, "accepted-task");
      assert.equal(run?.status, "queued");
    }
    if (action !== "close popover") assert.equal(window.localStorage.getItem(key), null);
    window.localStorage.removeItem(key);
  });
}

for (const selfHost of [true, false]) {
  test(`batch recovery keeps the frozen key and cap across reload after ${selfHost ? "network loss" : "save failure"}`, async (t) => {
    const { env } = await import("@/env");
    const previous = env.VITE_SELF_HOST_MODE;
    const project = `recovery-${selfHost}`;
    const key = `node-flow-batch-queue:v2:${project}`;
    t.after(() => {
      env.VITE_SELF_HOST_MODE = previous;
      window.localStorage.removeItem(key);
    });
    env.VITE_SELF_HOST_MODE = selfHost;
    const doc = createNodeFlowDocument();
    doc.nodes.push(
      createNodeFlowNode(
        "video",
        { x: 0, y: 0 },
        {
          id: "shot",
          prompt: "Frozen request",
          video: {
            model: "happywan",
            mode: "text",
            resolution: "480p",
            duration: 2,
            aspectRatio: "16:9",
          },
        },
      ),
    );
    const queue = createNodeFlowBatchQueue(doc, ["shot"], Date.now(), {
      retryLimit: selfHost ? 1 : 2,
    });
    window.localStorage.setItem(key, JSON.stringify(queue));
    const readEntry = () =>
      parseNodeFlowBatchQueueState(window.localStorage.getItem(key))?.entries[0];
    let online = false;
    const harness = setup({
      initialDocument: doc,
      billingEnabled: !selfHost,
      persist: async () => {
        if (!online && !selfHost) throw new Error("offline");
      },
      submit: async () => {
        if (!online) throw new Error("network down");
        return {
          id: "accepted-task",
          projectId,
          status: "queued",
          results: [],
          errorMessage: null,
        };
      },
    });
    const flow = harness.render();
    const mount = () =>
      render(
        <I18nextProvider i18n={i18n}>
          <DialogsProvider>
            <NodeFlowBatchQueue
              container={document.body}
              open
              projectId={project}
              document={flow.readDocument()}
              readDocument={flow.readDocument}
              runNode={flow.run}
            />
          </DialogsProvider>
        </I18nextProvider>,
      );
    const first = mount();
    await act(async () => {
      await flush();
      for (const delay of [2600, 5100, 10100]) {
        harness.advance(delay);
        await flush();
      }
    });
    await waitFor(() => assert.equal(readEntry()?.attempts, 1));
    const frozen = getNodeFlowRun(flow.readDocument(), "shot")!;
    assert.equal(frozen.status, "unknown");
    assert.equal(readEntry()?.runId, frozen.id);
    assert.equal(readEntry()?.status, selfHost ? "failed" : "queued");
    assert.equal(harness.submittedKeys.length, selfHost ? 1 : 0);
    first.unmount();
    flow.readDocument().nodes[0].draft.video!.duration = 8;
    online = true;
    if (!selfHost) {
      const due = readEntry()!.nextAttemptAt!;
      t.mock.method(Date, "now", () => due + 1);
    }
    const resumed = mount();
    if (selfHost) {
      const retry = await resumed.findByRole("button", { name: "Retry now" });
      assert.equal(harness.submittedKeys.length, 1);
      fireEvent.click(retry);
    }
    await waitFor(() => assert.equal(readEntry()?.taskId, "accepted-task"));
    assert.equal(readEntry()?.status, "submitted");
    assert.equal(readEntry()?.recovering, undefined);
    assert.deepEqual(harness.submittedCaps, selfHost ? [0, 0] : [120_000]);
    for (const id of harness.submittedKeys) assert.equal(id, frozen.id);
    for (const input of harness.submittedInputs) assert.deepEqual(input, frozen.request.input);
  });
}

test("self-host confirms duration without a price and blocks changed settings before POST", async (t) => {
  const { env } = await import("@/env");
  const previous = env.VITE_SELF_HOST_MODE;
  t.after(() => {
    env.VITE_SELF_HOST_MODE = previous;
  });
  env.VITE_SELF_HOST_MODE = true;
  const doc = createNodeFlowDocument();
  const shot = createNodeFlowNode(
    "video",
    { x: 0, y: 0 },
    {
      id: "shot",
      prompt: "Move",
      video: {
        model: "happywan",
        mode: "text",
        resolution: "720p",
        duration: 4,
        aspectRatio: "16:9",
      },
    },
  );
  doc.nodes.push(shot);
  const submissions: import("@/pages/node-flow/use-node-flow").NodeFlowRunApproval[] = [];
  const view = render(
    <I18nextProvider i18n={i18n}>
      <DialogsProvider>
        <NodeFlowBatchQueue
          container={document.body}
          document={doc}
          projectId="self-host"
          open
          runNode={async (_, approval) => {
            if (approval) submissions.push(approval);
            return { status: "blocked", errorCode: "changed" };
          }}
        />
      </DialogsProvider>
    </I18nextProvider>,
  );
  fireEvent.click(view.getByRole("button", { name: "Start batch" }));
  const confirm = await view.findByRole("alertdialog");
  assert.match(confirm.textContent ?? "", /4s total/);
  assert.doesNotMatch(document.body.textContent ?? "", /\$/);
  assert.equal(submissions.length, 0);
  const { within } = await import("@testing-library/react");
  const { toast } = await import("sonner");
  const notices = t.mock.method(toast, "info", () => 0);
  shot.draft.video!.duration = 8;
  fireEvent.click(within(confirm).getByRole("button", { name: "Start batch" }));
  await waitFor(() => assert.equal(notices.mock.callCount(), 1));
  assert.equal(notices.mock.calls[0].arguments[0], nodeFlow.batch.selectionChanged);
  assert.equal(submissions.length, 0);
  shot.draft.video!.duration = 4;
  fireEvent.click(view.getByRole("button", { name: "Start batch" }));
  const retry = await view.findByRole("alertdialog");
  fireEvent.click(within(retry).getByRole("button", { name: "Start batch" }));
  await waitFor(() => assert.equal(submissions.length, 1));
  assert.equal(submissions[0].approvedMicroUsd, undefined);
  assert.equal(submissions[0].check?.(), null);
  shot.draft.video!.duration = 8;
  assert.equal(submissions[0].check?.(), "changed");
  const retryButton = await view.findByRole("button", { name: "Retry now" });
  fireEvent.click(retryButton);
  const changed = await view.findByRole("alertdialog");
  assert.match(changed.textContent ?? "", /8s total/);
  assert.doesNotMatch(changed.textContent ?? "", /\$/);
  fireEvent.click(within(changed).getByText("Cancel"));
  await waitFor(() => assert.equal(view.queryByRole("alertdialog"), null));
  assert.equal(submissions.length, 1);

  fireEvent.click(retryButton);
  const stale = await view.findByRole("alertdialog");
  shot.draft.video!.duration = 6;
  fireEvent.click(within(stale).getByRole("button", { name: "Retry now" }));
  await waitFor(() => assert.equal(notices.mock.callCount(), 2));
  assert.equal(submissions.length, 1);
  fireEvent.click(retryButton);
  const latest = await view.findByRole("alertdialog");
  assert.match(latest.textContent ?? "", /6s total/);
  fireEvent.click(within(latest).getByRole("button", { name: "Retry now" }));
  await waitFor(() => assert.equal(submissions.length, 2));
  assert.equal(submissions[1].approvedMicroUsd, undefined);
  assert.equal(submissions[1].check?.(), null);
});
