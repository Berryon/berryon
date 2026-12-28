import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { NodeFlowVideoEdit } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { render, fireEvent, cleanup, act } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { nodeFlow } = await import("@/locales/en/node-flow");
const { VideoToolDialog } = await import("./video-tool-dialog");
afterEach(cleanup);
after(() => dom.restore());
test("edit requires a written change and freezes one approval during repeated clicks", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { nodeFlow } } });
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const projectId = crypto.randomUUID(),
    videoUrl = "https://cdn.berryon.ai/input.mp4";
  const source = { videoUrl, inputWidth: 1280, inputHeight: 720, inputDuration: 5, frames: 120 };
  const input = {
    ...source,
    projectId,
    model: "happywan",
    tool: "edit",
    resolution: "720p",
    prompt: "",
  };
  client.setQueryData(["video-tool-quote", projectId, videoUrl, "edit"], {
    source,
    choices: [{ input, approvedMicroUsd: 1200000 }],
  });
  const calls: NodeFlowVideoEdit[] = [];
  let finish!: (inserted: boolean) => void;
  const pending = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const ui = render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <VideoToolDialog
          tool="edit"
          projectId={projectId}
          videoUrl={videoUrl}
          nodes={[]}
          disabled={false}
          nodeId="source"
          onClose={() => {}}
          onSubmit={async (_id, _title, request) => {
            calls.push(request);
            return pending;
          }}
        />
      </I18nextProvider>
    </QueryClientProvider>,
  );
  const button = ui.getByRole("button", { name: /Create video node/ }) as HTMLButtonElement;
  assert.equal(button.disabled, true);
  fireEvent.change(ui.getByRole("textbox"), { target: { value: "  Add rain  " } });
  fireEvent.click(button);
  fireEvent.click(button);
  assert.deepEqual(calls, [
    {
      kind: "video-edit",
      approvedMicroUsd: 1200000,
      input: { ...input, prompt: "Add rain", referenceImages: [] },
    },
  ]);
  await act(async () => finish(true));
  client.clear();
});
