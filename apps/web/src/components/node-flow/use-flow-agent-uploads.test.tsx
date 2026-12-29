import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import type { NodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";

const dom = installDomTestGlobals();
const { cleanup, renderHook } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18n = (await import("i18next")).createInstance();
await i18n.init({ lng: "en", resources: { en: { assets: {}, canvas: {}, nodeFlow: {} } } });
const { useFlowAgentUploads } = await import("./use-flow-agent-uploads");

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const originalFetch = globalThis.fetch;
const originalImage = globalThis.Image;
const originalRequest = globalThis.XMLHttpRequest;
afterEach(cleanup);
after(() => {
  globalThis.fetch = originalFetch;
  globalThis.Image = originalImage;
  globalThis.XMLHttpRequest = originalRequest;
  dom.restore();
});

test("a failed upload adds nothing and its retry adds one node with the uploaded media", async () => {
  let online = false;
  let active = 0;
  let presigns = 0;
  let mostActive = 0;
  globalThis.Image = class {
    naturalWidth = 90;
    naturalHeight = 160;
    onload = () => {};
    set src(_value: string) {
      queueMicrotask(() => this.onload());
    }
  } as never;
  globalThis.XMLHttpRequest = class {
    status = 200;
    upload = {};
    onload = () => {};
    onloadend = () => {};
    open() {}
    setRequestHeader() {}
    send() {
      queueMicrotask(() => {
        this.onload();
        this.onloadend();
      });
    }
  } as never;
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.endsWith("/presign")) {
      presigns++;
      if (!online)
        return Response.json({ success: false, error: { message: "Offline" } }, { status: 503 });
      mostActive = Math.max(mostActive, ++active);
      return Response.json({
        success: true,
        data: { uploadUrl: "https://storage.test/put", key: "k", uploadId: "u" },
      });
    }
    active--;
    return Response.json({
      success: true,
      data: { id: "asset", r2Url: "https://cdn.test/a", type: "image", title: "Shot" },
    });
  }) as typeof fetch;
  const added: unknown[] = [];
  const addNode = ((type: string, ...rest: unknown[]) => {
    added.push([type, ...rest]);
    return { id: `node-${added.length}`, title: "Shot" };
  }) as unknown as NodeFlowEditor["addNode"];
  const client = new QueryClient();
  const { result } = renderHook(() => useFlowAgentUploads({ scope: "user:one", addNode }), {
    wrapper: ({ children }) => (
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </I18nextProvider>
    ),
  });
  const file = new File([Buffer.from(PNG, "base64")], "shot.png", { type: "image/png" });

  assert.equal(await result.current.upload("a", file), null);
  assert.equal(presigns, 1);
  assert.equal(added.length, 0);
  assert.equal(result.current.fileFor("a"), file);

  online = true;
  const nodes = await Promise.all([
    result.current.upload("a", file),
    result.current.upload("b", file),
  ]);
  assert.deepEqual(
    nodes.map((node) => node?.id),
    ["node-1", "node-2"],
  );
  assert.equal(mostActive, 1);
  assert.deepEqual(added[0], [
    "image",
    undefined,
    [],
    { id: "asset", url: "https://cdn.test/a", width: 90, height: 160 },
    "Shot",
    "output",
    "preserve",
  ]);
  assert.equal(result.current.fileFor("a"), undefined);
});
