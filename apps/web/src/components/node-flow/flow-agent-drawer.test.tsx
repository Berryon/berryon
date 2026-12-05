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

test("Flow Agent drawer previews operations, tracks latest-only Undo, and resets applied on undo", async () => {
  const document = createNodeFlowDocument();
  const n1 = createNodeFlowNode(
    "image",
    { x: 0, y: 0 },
    { id: "n1", title: "Hero Keyframe", prompt: "Neon car" },
  );
  document.nodes.push(n1);

  const requests: FlowAgentPlanRequest[] = [];
  let appliedCount = 0;
  let undoCalls = 0;
  let turn = 0;

  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowAgentDrawer, {
        projectId: "proj-1",
        document,
        selectedNodeIds: ["n1"],
        open: true,
        canUndo: true,
        onUndo: () => {
          undoCalls += 1;
        },
        onOpenChange: () => {},
        onApplyOperations: (ops) => {
          appliedCount += ops.length;
          return {
            nodes: document.nodes,
            edges: document.edges,
            appliedCount: ops.length,
            idMap: { k1: "real-1", k2: "real-2" },
            warnings: [],
          };
        },
        planGraph: async (input) => {
          requests.push(input);
          turn += 1;
          if (turn === 1) {
            return {
              reply: "Added a video shot connected to your Hero Keyframe.",
              operations: [
                {
                  type: "add_node",
                  refId: "k1",
                  nodeType: "video",
                  title: "Neon Car Shot",
                  prompt: "Cyberpunk neon car in rain",
                  column: 1,
                  row: 0,
                },
                { type: "connect", source: "n1", target: "k1" },
              ],
            };
          }
          return {
            reply: "Added a second angle.",
            operations: [
              {
                type: "add_node",
                refId: "k2",
                nodeType: "image",
                title: "Detail Shot",
                prompt: "Wheel rim closeup",
                column: 1,
                row: 1,
              },
            ],
          };
        },
      }),
    ),
  );

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Add a video shot" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.send }));

  await waitFor(() => {
    assert.equal(requests.length, 1);
  });
  assert.equal(requests[0]?.nodes.length, 1);
  assert.deepEqual(requests[0]?.selectedNodeIds, ["n1"]);

  await waitFor(() => {
    assert.ok(screen.getByText(/Add Video node: Neon Car Shot/));
    assert.ok(screen.getByText(/Connect Hero Keyframe -> Neon Car Shot/));
  });

  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.applyPlan }));
  assert.equal(appliedCount, 2);
  assert.equal(screen.getAllByRole("button", { name: nodeFlowEn.flowAgent.undo }).length, 1);

  // Clicking Undo hides Undo and resets applied back to Apply Plan
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.undo }));
  assert.equal(undoCalls, 1);
  assert.equal(screen.queryAllByRole("button", { name: nodeFlowEn.flowAgent.undo }).length, 0);
  assert.equal(screen.getAllByRole("button", { name: nodeFlowEn.flowAgent.applyPlan }).length, 1);

  // Re-apply first plan, then plan and apply a second: only the latest applied message shows Undo
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.applyPlan }));
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Add a detail shot" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.send }));

  await waitFor(() => {
    assert.equal(requests.length, 2);
  });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.applyPlan }));
  assert.equal(screen.getAllByRole("button", { name: nodeFlowEn.flowAgent.undo }).length, 1);
});

test("Flow Agent drawer removes failed user turns from history and distinguishes 503 vs 422 auth errors", async () => {
  const document = createNodeFlowDocument();
  const requests: FlowAgentPlanRequest[] = [];
  let attempt = 0;

  render(
    React.createElement(
      I18nextProvider,
      { i18n },
      React.createElement(NodeFlowAgentDrawer, {
        projectId: "proj-1",
        document,
        selectedNodeIds: [],
        open: true,
        selfHostMode: true,
        onOpenChange: () => {},
        onApplyOperations: () => null,
        planGraph: async (input) => {
          requests.push(input);
          attempt += 1;
          if (attempt === 1) {
            throw new ApiError(
              "No LLM provider key is configured",
              "SERVICE_UNAVAILABLE",
              undefined,
              503,
            );
          }
          if (attempt === 2) {
            throw new ApiError("Rejected key", "BYOK_AUTH_FAILED", undefined, 422);
          }
          return { reply: "Recovered", operations: [] };
        },
      }),
    ),
  );

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "First attempt" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.send }));

  const firstAlert = await waitFor(() => screen.getByRole("alert"));
  assert.equal(firstAlert.getAttribute("data-kind"), "missing-key");
  assert.ok(firstAlert.textContent?.includes("BYOK"));

  // Input is restored so user can retry; history must not include the failed first attempt
  assert.equal((screen.getByRole("textbox") as HTMLTextAreaElement).value, "First attempt");
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.send }));

  await waitFor(() => {
    assert.equal(screen.getByRole("alert").getAttribute("data-kind"), "auth-failed");
  });
  assert.deepEqual(requests[1]?.history, []);

  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Third attempt" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.flowAgent.send }));
  await waitFor(() => {
    assert.equal(requests.length, 3);
  });
  assert.deepEqual(requests[2]?.history, []);
});
