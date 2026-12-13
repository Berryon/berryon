import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { NodeFlowAudioNodePanel } = await import("./audio-node-panel");
await i18n.init({ lng: "en", resources: {} });

afterEach(cleanup);
after(() => dom.restore());

test("audio generation uses the connected script unless locally overridden and validates both", () => {
  const node = createNodeFlowNode("audio", { x: 0, y: 0 }, { id: "audio", title: "Voice" });
  const submissions: string[] = [];
  const panel = (upstreamText: string) => (
    <I18nextProvider i18n={i18n}>
      <NodeFlowAudioNodePanel
        node={node}
        upstreamText={upstreamText}
        onGenerate={({ text }) => submissions.push(text)}
        onUpload={() => {}}
      />
    </I18nextProvider>
  );
  const { container, rerender } = render(panel("Connected text"));
  const input = container.querySelector("textarea")!;
  const generate = container.querySelector<HTMLButtonElement>("[data-audio-tts-generate]")!;
  assert.equal(input.placeholder, "Connected text");
  assert.equal(generate.disabled, false);
  fireEvent.click(generate);
  rerender(panel("x".repeat(100000)));
  assert.equal(generate.disabled, true);
  fireEvent.change(input, { target: { value: " Override " } });
  fireEvent.click(generate);
  assert.deepEqual(submissions, ["Connected text", "Override"]);
});
