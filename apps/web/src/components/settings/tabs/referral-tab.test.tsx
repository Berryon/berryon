import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { render, screen, fireEvent, act, cleanup } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { toast } = await import("sonner");
const { ReferralTab } = await import("./referral-tab");
const { i18n, i18nReady } = await import("@/i18n");
await i18nReady;
await i18n.changeLanguage("en");
await i18n.loadNamespaces(["settings"]);
after(() => dom.restore());

test("referral copy waits for permission and only confirms a successful write", async (t) => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(["referral", "stats"], { referralCode: "example" });
  t.after(() => {
    cleanup();
    client.clear();
  });
  let deny!: (error: Error) => void;
  const request = new Promise<void>((_, reject) => {
    deny = reject;
  });
  const write = t.mock.method(navigator.clipboard, "writeText", () => request);
  const success = t.mock.method(toast, "success", () => "success");
  const failure = t.mock.method(toast, "error", () => "failure");
  render(
    <QueryClientProvider client={client}>
      <ReferralTab />
    </QueryClientProvider>,
  );
  const button = screen.getByRole("button", { name: i18n.t("settings:referral.copyLink") });
  fireEvent.click(button);
  assert.equal(success.mock.callCount(), 0);
  await act(async () => {
    deny(new Error("Denied"));
  });
  assert.equal(failure.mock.callCount(), 1);
  assert.equal(success.mock.callCount(), 0);
  write.mock.mockImplementation(async () => {});
  await act(async () => {
    fireEvent.click(button);
  });
  assert.equal(success.mock.callCount(), 1);
  assert.deepEqual(write.mock.calls[1]?.arguments, [`${window.location.origin}/?ref=example`]);
});
