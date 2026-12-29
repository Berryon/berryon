import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { env } from "@/env";
import { installDesktopAccount, signedInAccount } from "@/lib/desktop-account-test-harness";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
const originalSelfHost = env.VITE_SELF_HOST_MODE;
env.VITE_SELF_HOST_MODE = true;
const owner = "11111111-1111-4111-8111-111111111100";
const requests: { path: string; body: Record<string, unknown> | null }[] = [];
let failure: { status: number; code: string } | null = null;
let tasks: unknown[] = [];
globalThis.fetch = async (input, init) => {
  const request = input instanceof Request ? input : null;
  const path = new URL(request?.url ?? String(input), "http://localhost").pathname;
  const raw = request ? await request.text() : init?.body;
  requests.push({ path, body: typeof raw === "string" && raw ? JSON.parse(raw) : null });
  if (path.endsWith("/get-session"))
    return Response.json({ user: { id: owner }, session: { id: "local", userId: owner } });
  if (/history$/.test(path))
    return Response.json({ success: true, data: { tasks, nextCursor: null, mediaFacts: {} } });
  if (path.endsWith("/api/byok"))
    return Response.json({
      success: true,
      data: {
        selfHostMode: true,
        providers: [],
        mediaModelProviders: { "nano-banana-2": ["fal"] },
      },
    });
  if (failure && /marketing-tools\/(video|generate)$|tasks\/retry$/.test(path))
    return Response.json(
      { success: false, error: { message: "raw", code: failure.code } },
      { status: failure.status },
    );
  return Response.json({ success: true, data: { tariffs: null, tasks: [], items: [] } });
};
const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { QueryClientProvider } = await import("@tanstack/react-query");
const { MemoryRouter } = await import("react-router");
const { toast } = await import("sonner");
const { queryClient } = await import("@/lib/query-client");
const { common } = await import("@/locales/en/common");
const { StudioWorkspace } = await import("./studio-workspace");

const desktop = installDesktopAccount(signedInAccount);
afterEach(() => {
  cleanup();
  toast.dismiss();
  queryClient.clear();
  requests.length = 0;
  desktop.calls.length = 0;
  failure = null;
  tasks = [];
  window.localStorage.clear();
  window.sessionStorage.clear();
});
after(() => {
  desktop.remove();
  env.VITE_SELF_HOST_MODE = originalSelfHost;
  globalThis.fetch = originalFetch;
  dom.restore();
});

async function open(aiSource: "cloud" | "byok" | null) {
  desktop.publish({ ...signedInAccount, aiSource });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/app"]}>
        <StudioWorkspace Welcome={() => <p>Welcome</p>} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => assert.ok(requests.some(({ path }) => /history$/.test(path))));
  const find = <T extends Element>(selector: string) => {
    const element = view.container.querySelector<T>(selector);
    assert.ok(element, selector);
    return element;
  };
  return {
    view,
    prompt: () => find<HTMLTextAreaElement>("[data-studio-prompt-input]"),
    submit: () => find<HTMLButtonElement>("[data-studio-submit]"),
    priced: () => view.container.querySelector("[data-studio-cta-price]") !== null,
    type: (value: string) =>
      fireEvent.change(find("[data-studio-prompt-input]"), { target: { value } }),
  };
}
const publish = (aiSource: "cloud" | "byok" | null) =>
  act(async () => desktop.publish({ ...signedInAccount, aiSource }));
const press = (element: Element) =>
  act(async () => {
    fireEvent.click(element);
  });
const toasts = () => toast.getToasts().map((item) => ("title" in item ? item.title : null));
const byokReads = () => requests.filter(({ path }) => path.endsWith("/api/byok")).length;
const submissions = () =>
  requests.filter(({ path }) => /marketing-tools\/(video|generate)$/.test(path));

test("an open Studio follows the AI source at once and keeps what was typed", async () => {
  const studio = await open("cloud");
  studio.type("A quiet studio");
  assert.equal(studio.priced(), true);
  assert.equal(byokReads(), 0);

  await publish("byok");
  assert.equal(studio.priced(), false);
  assert.equal(studio.prompt().value, "A quiet studio");
  await waitFor(() => assert.equal(byokReads(), 1));

  await publish("cloud");
  assert.equal(studio.priced(), true);
  assert.equal(studio.view.container.querySelector("[data-studio-key-notice]"), null);
});

test("an untouched composer takes the defaults of the new source", async () => {
  const studio = await open("byok");
  await waitFor(() => assert.match(studio.submit().textContent ?? "", /Add API key/));
  assert.equal(studio.view.container.querySelector("[data-studio-cta-price]"), null);
  await publish("cloud");
  assert.equal(studio.priced(), true);
  studio.type("Rain");
  await press(studio.submit());
  await waitFor(() => assert.equal(submissions().length, 1));
  const [sent] = submissions();
  assert.match(sent.path, /video$/);
  assert.equal(typeof sent.body?.approvedMicroUsd, "number");
});

test("after Skip, Generate offers both sources and sends nothing", async () => {
  const studio = await open(null);
  studio.type("A quiet studio");
  await press(studio.submit());
  await waitFor(() => assert.deepEqual(toasts(), [common.apiKeys.sourceTitle]));
  assert.equal(submissions().length, 0);
  assert.equal(byokReads(), 0);
  assert.equal(studio.prompt().value, "A quiet studio");
});

test("a Cloud refusal names its next step and never looks like an expired session", async () => {
  const studio = await open("cloud");
  studio.type("A quiet studio");
  for (const [status, code, title] of [
    [402, "CLOUD_BALANCE_EMPTY", common.apiKeys.cloudBalanceTitle],
    [401, "CLOUD_SIGN_IN_REQUIRED", common.apiKeys.cloudSignInTitle],
    [503, "CLOUD_UNREACHABLE", common.apiKeys.cloudUnreachableTitle],
    [503, "CLOUD_FEATURE_UNAVAILABLE", common.apiKeys.cloudFeatureTitle],
  ] as const) {
    failure = { status, code };
    await press(studio.submit());
    await waitFor(() => assert.deepEqual(toasts(), [title], code));
    assert.equal(studio.view.container.querySelector("[data-studio-auth-gate]"), null);
    assert.equal(studio.prompt().value, "A quiet studio");
  }
});

test("a failed card offers its next step, and a changed price never replaces a typed prompt", async () => {
  tasks = [
    {
      id: "failed-1",
      type: "image_generate",
      status: "failed",
      provider: "desktop_cloud",
      providerModel: "nano-banana-3",
      errorCode: "CLOUD_BALANCE_EMPTY",
      reservedMicroUsd: 0,
      reservationStatus: "refunded",
      createdAt: new Date().toISOString(),
      results: null,
      generation: {
        kind: "image",
        remixable: true,
        prompt: "Earlier prompt",
        aspectRatio: "1:1",
        imageSize: "1K",
        quality: null,
        numberOfImages: 1,
        width: null,
        height: null,
        background: null,
        midjourneyOptions: null,
        longImage: null,
        referenceImages: [],
        missingReferences: 0,
      },
    },
  ];
  const studio = await open("cloud");
  const card = await waitFor(() => {
    const element = studio.view.container.querySelector('[data-studio-task="failed-1"]');
    assert.ok(element);
    return element;
  });
  await press(card.querySelector('[data-add-api-key="topUp"]')!);
  await waitFor(() => assert.deepEqual(desktop.calls, ["openTopUp"]));

  studio.type("Half a thought");
  failure = { status: 409, code: "PRICE_CHANGED" };
  const retry = () => press(studio.view.getByRole("button", { name: "Retry" }));
  await retry();
  await waitFor(() => assert.deepEqual(toasts(), [common.errors.priceChanged]));
  assert.equal(studio.prompt().value, "Half a thought");

  studio.type("");
  await retry();
  await waitFor(() => assert.equal(studio.prompt().value, "Earlier prompt"));
});
