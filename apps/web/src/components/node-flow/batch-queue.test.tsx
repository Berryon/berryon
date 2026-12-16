import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const { render, fireEvent, cleanup, waitFor } = await import("@testing-library/react");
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

test("a price change during confirmation reopens the batch with the revised total", async (context) => {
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
