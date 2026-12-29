import assert from "node:assert/strict";
import test, { after, afterEach, type TestContext } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { GenerationsPage } from "@/lib/generations-page";

const dom = installDomTestGlobals();
const originalFetch = globalThis.fetch;
globalThis.fetch = (async () =>
  Response.json({
    user: { id: "history-owner" },
    session: { id: "local", userId: "history-owner" },
  })) as typeof fetch;
await import("@/lib/auth-client");
globalThis.fetch = originalFetch;
const { cleanup, render, waitFor } = await import("@testing-library/react");
const { MemoryRouter } = await import("react-router");
const { queryClient } = await import("@/lib/query-client");
const { MarketingToolHistory } = await import("./MarketingToolHistory");

afterEach(() => {
  cleanup();
  queryClient.clear();
});
after(() => dom.restore());

const page: GenerationsPage = {
  href: "/all-work",
  linkLabel: { en: "See all work", "zh-CN": "全部", ja: "すべて", ko: "전체" },
};

async function renderHistory(
  t: TestContext,
  props: { toolSlug?: string; fullPage: GenerationsPage | null },
  tasks = [{ id: "task-1", status: "succeeded", createdAt: "2026-01-01T00:00:00Z", results: [] }],
) {
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.endsWith("/marketing-tools/history")) return Response.json(null);
    const nextCursor = tasks.length ? { createdAt: "2026-01-01T00:00:00Z", id: "task-1" } : null;
    return Response.json({ success: true, data: { tasks, nextCursor } });
  });
  const view = render(
    <MemoryRouter>
      <MarketingToolHistory isSignedIn locale="en" {...props} />
    </MemoryRouter>,
  );
  await waitFor(() => {
    if (tasks.length) assert.ok(view.container.querySelector("[data-task-id]"));
    else view.getByText("Your generated images will appear here.");
  });
  return view;
}

test("a tool page links to the full page instead of loading older work in place", async (t) => {
  const view = await renderHistory(t, { toolSlug: "photo-to-anime", fullPage: page });
  assert.equal(view.getByRole("link", { name: "See all work" }).getAttribute("href"), "/all-work");
  assert.equal(view.queryByRole("button", { name: "Show more" }), null);
});

test("without a full page the list still loads older work in place", async (t) => {
  const view = await renderHistory(t, { toolSlug: "photo-to-anime", fullPage: null });
  assert.ok(view.getByRole("button", { name: "Show more" }));
  assert.equal(view.queryByRole("link", { name: "See all work" }), null);
});

test("an empty tool page does not send people to an empty full page", async (t) => {
  const view = await renderHistory(t, { toolSlug: "photo-to-anime", fullPage: page }, []);
  assert.equal(view.queryByRole("link", { name: "See all work" }), null);
});
