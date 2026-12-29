import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDesktopAccount, signedInAccount } from "@/lib/desktop-account-test-harness";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { projects } from "@/locales/en/projects";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
let createGate: Promise<void> | undefined;
const requests: { url: string; body: unknown }[] = [];
globalThis.fetch = async (input, init) => {
  const request = input instanceof Request ? input : null;
  const url = request?.url ?? String(input);
  const raw = request ? await request.text() : init?.body;
  requests.push({ url, body: typeof raw === "string" && raw ? JSON.parse(raw) : null });
  if (url.endsWith("/get-session")) {
    return Response.json({ user: { id: "owner" }, session: { id: "local", userId: "owner" } });
  }
  await createGate;
  return Response.json({ success: true, data: { id: "project-1", name: "Poster" } });
};
const { useSession } = await import("@/lib/auth-client");
const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { MemoryRouter, useLocation } = await import("react-router");
const { readPendingGenerationDraft } = await import("@/lib/pending-generation-draft-storage");
const { StudioAgentDock } = await import("./studio-agent-dock");
const { useStudioAgentComposer } = await import("./use-studio-agent-composer");
const i18n = createInstance();
await i18n.init({ lng: "en", resources: { en: { projects } } });

const submitted: string[] = [];
let authRequests = 0;
afterEach(() => {
  cleanup();
  requests.length = 0;
  submitted.length = 0;
  authRequests = 0;
  createGate = undefined;
  window.sessionStorage.clear();
});
after(() => {
  globalThis.fetch = originalFetch;
  dom.restore();
});

function Harness({ ownerId, keyMissing = false }: { ownerId?: string; keyMissing?: boolean }) {
  const prompt = "  A launch poster  ";
  const composer = useStudioAgentComposer({
    prompt,
    ownerId,
    onRequireAuth: () => {
      authRequests += 1;
    },
    onSubmitted: () => submitted.push(prompt),
  });
  return (
    <>
      <output data-testid="owner">{useSession().data?.user?.id}</output>
      <output data-testid="path">{useLocation().pathname}</output>
      <StudioAgentDock
        locale="en"
        modes={["image", "agent"]}
        onModeChange={() => {}}
        prompt={prompt}
        onPromptChange={() => {}}
        composer={composer}
        keyMissing={keyMissing}
      />
    </>
  );
}

function renderDock(props: Parameters<typeof Harness>[0]) {
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/app"]}>
          <Harness {...props} />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  );
}

const createRequests = () => requests.filter(({ url }) => url.endsWith("/api/projects"));

test("Agent mode opens one new canvas with the prompt waiting as an Agent draft", async () => {
  const view = renderDock({ ownerId: "owner" });
  await waitFor(() => assert.equal(view.getByTestId("owner").textContent, "owner"));
  const start = view.getByRole("button", { name: "Start on canvas" });
  await act(async () => {
    fireEvent.click(start);
    fireEvent.click(start);
  });
  await waitFor(() => assert.equal(view.getByTestId("path").textContent, "/canvas/project-1"));
  assert.equal(createRequests().length, 1);
  assert.deepEqual(submitted, ["  A launch poster  "]);
  const draft = readPendingGenerationDraft("project-1");
  assert.equal(draft?.mode, "agent");
  assert.equal(draft?.prompt, "A launch poster");
});

test("a signed-out visitor is asked to sign in and no project is created", async () => {
  const view = renderDock({});
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Start on canvas" }));
  });
  assert.equal(authRequests, 1);
  assert.equal(createRequests().length, 0);
});

test("without a chat key the button leads to key settings instead of creating a project", async () => {
  const view = renderDock({ ownerId: "owner", keyMissing: true });
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Add API key" }));
  });
  assert.equal(createRequests().length, 0);
  assert.match(view.container.textContent ?? "", /chat model key/);
});

test("leaving before the project exists keeps no draft and does not hijack navigation", async () => {
  const gate = Promise.withResolvers<void>();
  createGate = gate.promise;
  const view = renderDock({ ownerId: "owner" });
  await waitFor(() => assert.equal(view.getByTestId("owner").textContent, "owner"));
  await act(async () => {
    fireEvent.click(view.getByRole("button", { name: "Start on canvas" }));
  });
  await waitFor(() => assert.equal(createRequests().length, 1));
  view.unmount();
  await act(async () => gate.resolve());
  assert.deepEqual(submitted, []);
  assert.equal(readPendingGenerationDraft("project-1"), null);
});

test("after Skip, Agent offers both sources before a project is created", async () => {
  const desktop = installDesktopAccount(signedInAccount);
  desktop.publish({ ...signedInAccount, aiSource: null });
  try {
    const view = renderDock({ ownerId: "owner" });
    await waitFor(() => assert.equal(view.getByTestId("owner").textContent, "owner"));
    const start = () =>
      act(async () => {
        fireEvent.click(view.getByRole("button", { name: "Start on canvas" }));
      });
    await start();
    assert.equal(createRequests().length, 0);
    assert.deepEqual(submitted, []);
    act(() => desktop.publish(signedInAccount));
    await start();
    await waitFor(() => assert.equal(createRequests().length, 1));
  } finally {
    cleanup();
    desktop.remove();
  }
});
