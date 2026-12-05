import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { createNodeFlowDocument, type FlowAgentPlanRequest } from "@repo/shared";
import { ApiError } from "@/lib/api";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { createNodeFlowNode } = await import("@/lib/node-flow");
const { NodeFlowAgentDrawer } = await import("./flow-agent-drawer");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

afterEach(() => cleanup());
after(() => dom.restore());

test("Flow Agent drawer sends serialized graph, previews operations, and applies plan", async () => {
  const document = createNodeFlowDocument();
  const n1 = createNodeFlowNode(
    "text",
    { x: 0, y: 0 },
    { id: "n1", title: "Idea", text: "Neon car" },
  );
  document.nodes.push(n1);

  const requests: FlowAgentPlanRequest[] = [];
  let appliedCount = 0;

  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowAgentDrawer, {
        projectId: "proj-1",
        document,
        selectedNodeIds: ["n1"],
        open: true,
        onOpenChange: () => {},
        onApplyOperations: (ops) => {
          appliedCount = ops.length;
          return {
            nodes: document.nodes,
            edges: document.edges,
            appliedCount: ops.length,
            idMap: { k1: "real-1" },
            warnings: [],
          };
        },
        planGraph: async (input) => {
          requests.push(input);
          return {
            reply: "Added a keyframe image node connected to your Idea node.",
            operations: [
              {
                type: "add_node",
                refId: "k1",
                nodeType: "image",
                title: "Neon Car Shot",
                prompt: "Cyberpunk neon car in rain",
                column: 1,
                row: 0,
              },
              { type: "connect", source: "n1", target: "k1" },
            ],
          };
        },
      }),
    ),
  );

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Add a keyframe image" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.send }));

  await waitFor(() => {
    assert.equal(requests.length, 1);
  });
  assert.equal(requests[0]?.nodes.length, 1);
  assert.deepEqual(requests[0]?.selectedNodeIds, ["n1"]);

  await waitFor(() => {
    assert.ok(screen.getByText(/Add Image node: Neon Car Shot/));
    assert.ok(screen.getByText(/Connect Idea -> Neon Car Shot/));
  });

  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.applyPlan }));
  assert.equal(appliedCount, 2);
});

test("Flow Agent drawer displays BYOK Settings callout on 503 missing key error", async () => {
  const document = createNodeFlowDocument();

  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowAgentDrawer, {
        projectId: "proj-1",
        document,
        selectedNodeIds: [],
        open: true,
        onOpenChange: () => {},
        onApplyOperations: () => null,
        planGraph: async () => {
          throw new ApiError(
            "No LLM provider key is configured",
            "SERVICE_UNAVAILABLE",
            undefined,
            503,
          );
        },
      }),
    ),
  );

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Build a flow" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.send }));

  const alert = await waitFor(() => screen.getByRole("alert"));
  assert.ok(alert.textContent?.includes("BYOK"));
});
