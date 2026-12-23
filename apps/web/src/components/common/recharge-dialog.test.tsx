import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { render, fireEvent, cleanup } = await import("@testing-library/react");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { MemoryRouter } = await import("react-router");
const { common } = await import("@/locales/en/common");
const { publicMessages } = await import("@/locales/en/public");
const { RechargePricingContent, TOPUP_PRESETS_USD } = await import("./recharge-dialog");

const i18n = createInstance();
await i18n.init({
  defaultNS: "common",
  fallbackLng: "en",
  interpolation: { escapeValue: false },
  lng: "en",
  resources: { en: { common, public: publicMessages } },
});

afterEach(cleanup);
after(() => dom.restore());

function renderRecharge() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={["/pricing"]}>
          <RechargePricingContent isActive={false} />
        </MemoryRouter>
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

test("keeps preset cards anchored at $10+ while allowing $5 minimum via custom top-up", () => {
  assert.deepEqual([...TOPUP_PRESETS_USD], [10, 25, 50, 100]);

  const view = renderRecharge();
  const preset10 = view.getByRole("button", { name: "$10.00" });
  const preset25 = view.getByRole("button", { name: "$25.00" });
  const customInput = view.getByLabelText("Custom top-up") as HTMLInputElement;

  assert.equal(view.queryByRole("button", { name: "$5.00" }), null);
  assert.equal(preset10.getAttribute("aria-pressed"), "true");
  assert.equal(customInput.value, "");
  assert.ok(view.getByText("Minimum $5"));
  assert.ok(view.getByRole("button", { name: "Pay $10.00" }));

  fireEvent.change(customInput, { target: { value: "5" } });
  assert.equal(preset10.getAttribute("aria-pressed"), "false");
  assert.equal(preset25.getAttribute("aria-pressed"), "false");
  assert.equal(customInput.getAttribute("aria-invalid"), "false");
  const pay5 = view.getByRole("button", { name: "Pay $5.00" }) as HTMLButtonElement;
  assert.equal(pay5.disabled, false);

  fireEvent.change(customInput, { target: { value: "4.99" } });
  assert.equal(customInput.getAttribute("aria-invalid"), "true");
  assert.ok(view.getByRole("alert"));
  const disabledCta = view.getByRole("button", { name: "Enter an amount" }) as HTMLButtonElement;
  assert.equal(disabledCta.disabled, true);

  fireEvent.click(preset25);
  assert.equal(customInput.value, "");
  assert.equal(preset25.getAttribute("aria-pressed"), "true");
  assert.ok(view.getByRole("button", { name: "Pay $25.00" }));
});
