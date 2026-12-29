import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { act, cleanup, configure, fireEvent, render, waitFor } = await import(
  "@testing-library/react"
);
configure({ asyncUtilTimeout: 10_000 });
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const { createMemoryRouter, RouterProvider } = await import("react-router");
const i18n = (await import("i18next")).createInstance();
const { nodeFlow } = await import("@/locales/en/node-flow");
const { canvas } = await import("@/locales/en/canvas");
const { common } = await import("@/locales/en/common");
const { env } = await import("@/env");
const { getCurrentUserId } = await import("@/lib/auth-client");
const { DialogsProvider } = await import("@/components/common/dialogs");
const { projectKeys } = await import("@/hooks/use-projects");
const { NodeFlowPage } = await import("./index");
await i18n.init({
  lng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { canvas, common, nodeFlow } },
});

Object.assign(env, { VITE_DEV_MOCK_SESSION: true });
const ownerId = getCurrentUserId()!;
const projectId = "11111111-1111-4111-8111-111111111111";
const originals = {
  fetch: globalThis.fetch,
  Image: globalThis.Image,
  XMLHttpRequest: globalThis.XMLHttpRequest,
};
afterEach(() => {
  cleanup();
  localStorage.clear();
});
after(() => {
  configure({ asyncUtilTimeout: 1000 });
  Object.assign(globalThis, originals);
  dom.restore();
});

class Request {
  static sent: Request[] = [];
  status = 200;
  aborted = false;
  file!: File;
  upload: { onprogress?: (event: object) => void; onload?: () => void } = {};
  onload = () => {};
  onloadend = () => {};
  onabort = () => {};
  open() {}
  setRequestHeader() {}
  send(file: File) {
    this.file = file;
    Request.sent.push(this);
  }
  abort() {
    this.aborted = true;
    this.onabort();
    this.onloadend();
  }
  finish() {
    this.upload.onload?.();
    this.onload();
    this.onloadend();
  }
}

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const png = (name: string) => new File([PNG], name, { type: "image/png" });

test("files chosen during an upload join it, and cancel keeps the finished ones", async () => {
  let confirmed = 0;
  globalThis.XMLHttpRequest = Request as never;
  globalThis.Image = class {
    naturalWidth = 90;
    naturalHeight = 160;
    onload = () => {};
    set src(_value: string) {
      queueMicrotask(() => this.onload());
    }
  } as never;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const { pathname } = new URL(
      input instanceof globalThis.Request ? input.url : String(input),
      "http://localhost",
    );
    if (pathname === "/api/user/me")
      return Response.json({ success: true, data: { id: ownerId, balanceMicroUsd: 5_000_000 } });
    if (pathname.endsWith("/presign"))
      return Response.json({
        success: true,
        data: { uploadUrl: "https://storage.test/put", key: "k" },
      });
    if (pathname.endsWith("/presign/confirm")) {
      const id = `asset-${++confirmed}`;
      return Response.json({
        success: true,
        data: { id, r2Url: `https://cdn.test/${id}.png`, type: "image", title: id },
      });
    }
    return Response.json({ success: false, error: { message: "offline" } }, { status: 404 });
  }) as typeof fetch;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(projectKeys(ownerId).detail(projectId), {
    id: projectId,
    userId: ownerId,
    name: "Coffee",
    canvasData: createNodeFlowDocument(),
  });
  const router = createMemoryRouter([{ path: "/flows/:id", element: <NodeFlowPage /> }], {
    initialEntries: [`/flows/${projectId}`],
  });
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>
        <DialogsProvider>
          <RouterProvider router={router} />
        </DialogsProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
  const find = (selector: string) => window.document.querySelector<HTMLElement>(selector);
  const status = () => find("[data-flow-upload-status]")?.textContent ?? "";
  const nodes = () => window.document.querySelectorAll(".react-flow__node").length;
  const choose = async (...files: File[]) => {
    const input = find('input[type="file"][accept="image/*,video/*,audio/*"]');
    assert.ok(input);
    Object.defineProperty(input, "files", { configurable: true, value: files });
    await act(async () => {
      fireEvent.change(input);
    });
  };
  await waitFor(() => assert.ok(find('button[aria-label="Upload media"]:not([disabled])')));
  assert.equal(find("[data-flow-upload-status]"), null);

  await choose(png("a.png"));
  await waitFor(() => assert.equal(Request.sent.length, 1));
  await choose(png("b.png"), png("c.png"));
  assert.match(status(), /Uploading 1 of 3: a\.png/);
  await act(async () => Request.sent[0].finish());
  await waitFor(() => assert.equal(Request.sent.length, 2));
  assert.equal(Request.sent[1].file.name, "b.png");
  assert.match(status(), /Uploading 2 of 3: b\.png/);
  assert.equal(nodes(), 1);

  await act(async () => {
    fireEvent.click(find('button[aria-label="Cancel upload"]')!);
  });
  assert.equal(Request.sent[1].aborted, true);
  assert.equal(find("[data-flow-upload-status]"), null);
  assert.equal(nodes(), 1);

  await choose(png("d.png"));
  await waitFor(() => assert.equal(Request.sent.length, 3));
  await act(async () => Request.sent[2].finish());
  await waitFor(() => assert.equal(nodes(), 2));
  assert.equal(confirmed, 2);
  assert.equal(find("[data-flow-upload-status]"), null);
});
