import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, render, fireEvent } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { FlowAgentMediaCard } = await import("./flow-agent-media-card");
await i18n.init({ lng: "en", defaultNS: "nodeFlow", resources: { en: { nodeFlow } } });
afterEach(cleanup);
after(() => dom.restore());
test("one approval for both named sources and the exact total", () => {
  let clicks = 0;
  const media = {
    approve: () => clicks++,
    dismiss: () => {},
    batch: {
      phase: "pending",
      totalMicroUsd: 120000,
      items: ["Shot 1", "Shot 2"].map((sourceTitle) => ({
        sourceTitle,
        title: "Upscale 2×",
        edit: { nodeId: sourceTitle },
        request: { approvedMicroUsd: 60000 },
      })),
    },
  };
  const ui = render(
    <I18nextProvider i18n={i18n}>
      <FlowAgentMediaCard
        media={media as never}
        document={createNodeFlowDocument()}
        disabled={false}
      />
    </I18nextProvider>,
  );
  for (const step of ui.getAllByRole("listitem"))
    assert.match(step.textContent ?? "", /Upscale 2×Shot [12]/);
  fireEvent.click(ui.getByRole("button", { name: "Approve edits $0.120" }));
  assert.equal(clicks, 1);
});
