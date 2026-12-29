import { type FlowAgentGraph, flowNodeToken } from "@repo/shared";
import { describe, expect, it } from "vitest";
import { FlowGraphSession } from "./flow-graph-session";

const node = (id: string, extra: Partial<FlowAgentGraph["nodes"][number]> = {}) => ({
  id,
  type: "image" as const,
  title: id.toUpperCase(),
  revision: `rev-${id}`,
  ...extra,
});

const graph = (...nodes: FlowAgentGraph["nodes"]): FlowAgentGraph => ({
  nodes,
  edges: [],
  selectedNodeIds: [],
});

describe("FlowGraphSession", () => {
  it("shows the model short ids and never the real ones", () => {
    const session = new FlowGraphSession({
      nodes: [node("uuid-a"), node("uuid-b", { title: "B" })],
      edges: [{ source: "uuid-a", target: "uuid-b" }],
      selectedNodeIds: ["uuid-b"],
    });
    const described = JSON.parse(session.describe());
    expect(described.nodes.map((entry: { id: string }) => entry.id)).toEqual(["n1", "n2"]);
    expect(described.edges).toEqual([["n1", "n2"]]);
    expect(described.selected).toEqual(["n2"]);
    expect(session.describe()).not.toMatch(/"uuid-|rev-/);
  });

  it("resolves referenced nodes only inside this canvas", () => {
    const session = new FlowGraphSession(graph(node("a"), node("b", { title: "Shot 2" })));
    const message = `Darken ${flowNodeToken("b", "Old name")} like ${flowNodeToken("elsewhere", "Stolen")}`;
    expect(session.describeMentions(message)).toBe(
      'Darken "Shot 2" [n2] like "Stolen" [deleted from the canvas]',
    );
  });

  it("resolves ids and pins the revision of every node whose content changes", () => {
    const session = new FlowGraphSession(graph(node("a"), node("b")));
    expect(
      session.resolve([
        { type: "add_node", refId: "clip", nodeType: "video" },
        { type: "connect", source: "n1", target: "clip" },
        { type: "update_node", nodeId: "n2", prompt: "Night" },
      ]),
    ).toEqual({
      operations: [
        { type: "add_node", refId: "clip", nodeType: "video" },
        { type: "connect", source: "a", target: "clip" },
        { type: "update_node", nodeId: "b", prompt: "Night" },
      ],
      expectedRevisions: { b: "rev-b" },
    });
  });

  it("keeps ids stable when the canvas changes between edits", () => {
    const session = new FlowGraphSession(graph(node("a"), node("b")));
    session.update({ graph: graph(node("b"), node("c")), created: { new: "c" } });
    expect(session.describeCreated({ new: "c" })).toBe('{"new":"n3"}');
    expect(session.resolve([{ type: "update_node", nodeId: "n2", title: "B2" }])).toMatchObject({
      operations: [{ nodeId: "b" }],
    });
    expect(session.resolve([{ type: "update_node", nodeId: "n1", title: "Gone" }])).toEqual({
      error: 'Unknown node "n1".',
    });
  });

  it("deletes only nodes added in this turn", () => {
    const session = new FlowGraphSession(graph(node("a")));
    session.update({
      graph: graph(node("a"), node("mine"), node("theirs")),
      created: { x: "mine" },
    });
    expect(session.resolve([{ type: "remove_node", nodeId: "n2" }])).toMatchObject({
      operations: [{ type: "remove_node", nodeId: "mine" }],
      expectedRevisions: { mine: "rev-mine" },
    });
    for (const nodeId of ["n1", "n3"])
      expect(session.resolve([{ type: "remove_node", nodeId }])).toHaveProperty("error");
  });

  it("rejects raw ids, reused refs and empty updates", () => {
    const session = new FlowGraphSession(graph(node("a")));
    expect(session.resolve([{ type: "connect", source: "a", target: "n1" }])).toHaveProperty(
      "error",
    );
    expect(
      session.resolve([
        { type: "add_node", refId: "x", nodeType: "text" },
        { type: "add_node", refId: "x", nodeType: "text" },
      ]),
    ).toHaveProperty("error");
    expect(session.resolve([{ type: "update_node", nodeId: "n1" }])).toHaveProperty("error");
  });

  it("shortens long text in the index and returns all of it on read", () => {
    const text = "x".repeat(900);
    const session = new FlowGraphSession(graph(node("a", { type: "text", text })));
    expect(session.describe()).toContain("900 characters");
    expect(JSON.parse(session.read(["n1", "n9"]).text)).toMatchObject({
      nodes: [{ id: "n1", text }],
      missing: ["n9"],
    });
  });
});

it("allows one automatic redo per reported node", () => {
  const canvas = graph(node("a"), node("b"));
  const report = {
    type: "flow_run",
    nodes: [{ nodeId: "a", title: "A", result: "succeeded" }],
  } as const;
  const first = new FlowGraphSession(canvas, { ...report, nodes: [...report.nodes] });
  expect(first.resolveRun(["n1"], true)).toMatchObject({ automaticRedo: true });
  const next = new FlowGraphSession(canvas, {
    ...report,
    nodes: [...report.nodes],
    automaticRedo: true,
  });
  expect(next.resolveRun(["n1"], true)).toHaveProperty("error");
  expect(next.resolveRun(["n2"], true)).toMatchObject({ automaticRedo: true });
});

it("bounds the film index for 100 shots, names this shot and distinguishes a short cut from a short source", () => {
  const nodes = Array.from({ length: 100 }, (_, i) =>
    node(`private-${i}`, { type: "video", title: "t".repeat(255) }),
  );
  const narration = "N".repeat(300);
  const session = new FlowGraphSession({
    ...graph(...nodes),
    film: {
      revision: "private-cut",
      shots: nodes.map(({ id }, i) => ({
        nodeId: id,
        trimStart: 1,
        trimEnd: 4,
        sourceSeconds: 6,
        narration,
        voiceSeconds: i === 0 ? 6 : i === 1 ? 3 : undefined,
        voicePending: i === 2,
      })),
      transition: "fade",
      captions: false,
      music: "Quiet piano",
      musicVolume: 0.4,
      shotAudioVolume: 0,
      duckMusic: true,
      voice: { model: "minimax-speech-2.8", voiceId: "Calm_Woman", speed: 1 },
      selectedNodeId: "private-99",
    },
  });
  const { film } = JSON.parse(session.describe());
  expect(film).toMatchObject({
    totalSeconds: 300,
    selectedShot: "n100",
    transition: "fade",
    captions: false,
    music: "Quiet piano",
    musicVolume: 40,
    originalSoundVolume: 0,
    duckMusic: true,
    voice: "Calm Woman",
  });
  expect(film.shots).toHaveLength(100);
  expect(film.shots[0]).toMatchObject({
    shot: "n1",
    in: 1,
    out: 4,
    length: 3,
    sourceSeconds: 6,
    voiceSeconds: 6,
    voiceTooLongFor: "source clip",
  });
  expect(film.shots[1].voiceTooLongFor).toBe("cut");
  expect(film.shots[2].voiceSeconds).toBe("pending");
  expect(JSON.stringify(film).length).toBeLessThan(25000);
  expect(session.describe()).not.toContain("private-");
  expect(JSON.parse(session.read(["n1"]).text).nodes[0].narration).toBe(narration);
});
