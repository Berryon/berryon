import assert from "node:assert/strict";
import test, { after } from "node:test";
import { createNodeFlowDocument, type FlowRunView } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { createNodeFlowNode } from "@/lib/node-flow";

const dom = installDomTestGlobals();
after(() => dom.restore());
const { renderHook } = await import("@testing-library/react");
const { findStepStart, useFlowPreviewImages } = await import("./use-flow-run-preview");

const run = (...phases: FlowRunView["steps"][number]["phase"][]) =>
  ({ steps: phases.map((phase, index) => ({ nodeId: `n${index}`, phase })) }) as FlowRunView;
const task = (id: string, status: "running" | "succeeded") => ({
  id,
  status,
  type: "video_generate" as const,
  createdAt: "2026-12-28T10:00:00.000Z",
});

test("a step takes its start time only from a task that must be its own", () => {
  const document = createNodeFlowDocument();
  const tasks = [task("a", "running"), task("b", "succeeded")];
  assert.deepEqual(findStepStart(tasks, [run("succeeded", "admitted")], document), {
    nodeId: "n1",
    startedAt: "2026-12-28T10:00:00.000Z",
  });
  assert.equal(findStepStart([...tasks, task("c", "running")], [run("admitted")], document), null);
  assert.equal(findStepStart(tasks, [run("admitted"), run("admitted")], document), null);
});

test("a size measured on a preview reaches the document once, when the picture does", () => {
  const picture = { id: "m", url: "https://img.berryon.ai/m" };
  const size = { width: 720, height: 1280 };
  const empty = createNodeFlowDocument();
  empty.nodes = [createNodeFlowNode("image", { x: 0, y: 0 }, { id: "a" })];
  const filled = { ...empty, nodes: [{ ...empty.nodes[0]!, media: picture }] };
  const loads: unknown[] = [];
  const measures: unknown[] = [];
  const load = (...args: unknown[]) => loads.push(args) > 0;
  const measure = (...args: unknown[]) => void measures.push(args);
  const { result, rerender } = renderHook(
    ({ document, measured }) => useFlowPreviewImages({ measured, measure }, document, load),
    { initialProps: { document: empty, measured: {} } },
  );
  assert.equal(result.current("a", picture, size), false);
  assert.deepEqual(measures, [["m", size]]);
  rerender({ document: empty, measured: { m: size } });
  assert.equal(loads.length, 0);
  rerender({ document: filled, measured: { m: size } });
  rerender({ document: { ...filled }, measured: { m: size } });
  assert.deepEqual(loads, [["a", picture, size]]);
});
