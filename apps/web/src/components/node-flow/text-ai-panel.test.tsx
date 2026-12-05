import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type FlowTextGenerateRequest } from "@repo/shared";
import { ApiError } from "@/lib/api";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { nodeFlow: nodeFlowZh } = await import("@/locales/zh-CN/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { NodeFlowUIProvider } = await import("./context");
const { NodeFlowTextAiPanel } = await import("./text-ai-panel");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

afterEach(() => cleanup());
after(() => dom.restore());

function collectLeafKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

test("en and zh-CN nodeFlow locales maintain 100% key parity", () => {
  assert.deepEqual(collectLeafKeys(nodeFlowEn), collectLeafKeys(nodeFlowZh));
});

test("Text AI panel sends upstream texts, updates TX node, and spawns storyboard shots", async () => {
  const document = createNodeFlowDocument();
  const upstream = createNodeFlowNode(
    "text",
    { x: 0, y: 0 },
    {
      id: "up-1",
      title: "Brand",
      text: "Minimalist glass bottle",
    },
  );
  const target = createNodeFlowNode(
    "text",
    { x: 400, y: 0 },
    {
      id: "tx-1",
      title: "Script",
      text: "Draft intro",
    },
  );
  document.nodes.push(upstream, target);
  document.edges.push({ id: "e1", source: "up-1", target: "tx-1" });

  const requests: FlowTextGenerateRequest[] = [];
  const updates: Array<{ id: string; text?: string }> = [];
  const appliedOps: unknown[] = [];

  render(
    React.createElement(
      NodeFlowUIProvider,
      {
        value: {
          projectId: "proj-1",
          document,
          disabled: false,
          onUpdateNode: (id: string, patch: { text?: string }) => {
            updates.push({ id, text: patch.text });
            return true;
          },
          onUncommittedDraftChange: () => {},
          onApplyFlowOperations: (ops: unknown[]) => {
            appliedOps.push(...ops);
            return {
              nodes: document.nodes,
              edges: document.edges,
              appliedCount: ops.length,
              idMap: {},
              warnings: [],
            };
          },
        } as never,
      },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowTextAiPanel, {
          node: target,
          generateText: async (input) => {
            requests.push(input);
            return {
              text: "Generated 2-shot visual breakdown",
              shots: [
                {
                  title: "Wide shot",
                  prompt: "Glass bottle in morning sunlight",
                  mediaType: "image",
                },
                { title: "Dolly in", prompt: "Slow push toward glass rim", mediaType: "video" },
              ],
            };
          },
        }),
      ),
    ),
  );

  assert.ok(screen.getByText("1 upstream"));
  fireEvent.click(screen.getByRole("tab", { name: nodeFlowEn.textAi.modes.storyboard }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Make a 2-shot launch" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.textAi.generate }));

  await waitFor(() => {
    assert.equal(requests.length, 1);
  });
  assert.equal(requests[0]?.mode, "storyboard");
  assert.deepEqual(requests[0]?.upstreamTexts, ["Brand: Minimalist glass bottle"]);
  assert.deepEqual(updates, [{ id: "tx-1", text: "Generated 2-shot visual breakdown" }]);

  await waitFor(() => {
    assert.ok(screen.getByText(/Wide shot/));
  });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.textAi.spawnAll }));
  assert.equal(appliedOps.length, 4);
});

test("Text AI panel renders BYOK Settings callout on 503 missing key error", async () => {
  const document = createNodeFlowDocument();
  const target = createNodeFlowNode("text", { x: 0, y: 0 }, { id: "tx-1", text: "Hello" });
  document.nodes.push(target);

  render(
    React.createElement(
      NodeFlowUIProvider,
      {
        value: {
          projectId: "proj-1",
          document,
          disabled: false,
          onUpdateNode: () => true,
          onUncommittedDraftChange: () => {},
        } as never,
      },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowTextAiPanel, {
          node: target,
          generateText: async () => {
            throw new ApiError(
              "No LLM provider key is configured",
              "SERVICE_UNAVAILABLE",
              undefined,
              503,
            );
          },
        }),
      ),
    ),
  );

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Expand this" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.textAi.generate }));

  const alert = await waitFor(() => screen.getByRole("alert"));
  assert.ok(alert.textContent?.includes("BYOK"));
});
