import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { nodeFlow } from "@/locales/en/node-flow";

const dom = installDomTestGlobals();
const { render, cleanup } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { FlowShareDialog } = await import("./flow-share-dialog");
after(() => {
  cleanup();
  dom.restore();
});
test("share trigger mounts without loading owner settings or exposing a token", async () => {
  const i18n = createInstance();
  await i18n.init({ lng: "en", resources: { en: { nodeFlow } } });
  const view = render(
    <I18nextProvider i18n={i18n}>
      <FlowShareDialog projectId="first" />
    </I18nextProvider>,
  );
  const button = view.getByRole("button", { name: "Share" });
  assert.equal(button.getAttribute("aria-haspopup"), "dialog");
  assert.equal(button.getAttribute("aria-expanded"), "false");
  assert.equal(view.queryByRole("textbox"), null);
});
