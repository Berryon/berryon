import "./output-review.test-support";
import { randomUUID } from "node:crypto";
import type {
  EditFilmAction,
  EditFlowAction,
  FlowAgentEditResult,
  FlowAgentGraph,
  RequestFilmAudioAction,
  RequestFlowRunAction,
} from "@repo/shared";
import { agentActionSchema, agentEventSchema, flowProposalKey } from "@repo/shared";
import { asc, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../../db";
import { agentEvents, agentMessages, agentRuns, flowRuns, projects } from "../../db/schema";
import { env } from "../../env";
import { listFlowRuns } from "../../lib/flow-runs";
import { servicesMiddleware } from "../../middleware/services";
import { createTestProject, createTestUser } from "../../test/setup";
import actionsRoute from "./actions";
import { createScriptedModel, type ModelResponder } from "./agent-question-journey.test-helpers";
import { createFlowChatRoute } from "./flow-chat";
import type { renderFlowMedia } from "./flow-media-render";
import type { MastraAgentLanguageModel } from "./mastra-model";

const owner = "flow-agent-owner";
vi.mock("../../lib/mock-session", async (load) => ({
  ...(await load<typeof import("../../lib/mock-session")>()),
  getSessionOrMock: async () => ({ user: { id: owner }, session: { id: "session" } }),
}));

const graph: FlowAgentGraph = {
  nodes: [2, 3].map((shot) => ({
    id: `node-${shot}`,
    type: "image",
    title: `Shot ${shot}`,
    prompt: `Day, shot ${shot}`,
    revision: `r${shot}`,
  })),
  edges: [],
  selectedNodeIds: [],
};

type Ack = { success: boolean; error?: string; flowResult?: FlowAgentEditResult };

describe("POST /flow/chat", () => {
  let projectId = "";

  beforeEach(async () => {
    await createTestUser({ id: owner, balanceMicroUsd: 1_000_000 });
    projectId = (await createTestProject(owner)).id;
    await db.update(projects).set({ editorType: "flow" }).where(eq(projects.id, projectId));
  });

  function createApp(respond: ModelResponder, renderMedia?: typeof renderFlowMedia) {
    const model = createScriptedModel(respond);
    const app = new Hono()
      .use("*", servicesMiddleware())
      .route(
        "/chat",
        createFlowChatRoute({
          renderMedia,
          createModel: () => ({
            model: model as unknown as MastraAgentLanguageModel,
            identity: { provider: "mock", protocol: "openai-chat-completions", model: "mock" },
          }),
        }),
      )
      .route("/actions", actionsRoute);
    const post = (path: string, body: unknown) =>
      app.request(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    return { model, post };
  }

  const body = (message: string) => ({
    projectId,
    clientSubmissionId: randomUUID(),
    message,
    graph,
  });

  async function drive<
    T extends EditFlowAction | EditFilmAction | RequestFilmAudioAction = EditFlowAction,
  >(post: ReturnType<typeof createApp>["post"], response: Response, onEdit: (action: T) => Ack) {
    expect(response.status).toBe(200);
    const actions: T[] = [];
    const events: string[] = [];
    let buffer = "";
    const decoder = new TextDecoder();
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      buffer += decoder.decode(chunk, { stream: true });
      const frames = buffer.split("\n\n");
      buffer = frames.pop() ?? "";
      for (const frame of frames) {
        const event = /^event: (.*)$/m.exec(frame)?.[1] ?? "";
        events.push(event);
        if (event !== "action") continue;
        const action = agentActionSchema.parse(JSON.parse(/^data: (.*)$/m.exec(frame)![1]!)) as T;
        actions.push(action);
        const { runId, toolCallId } = action;
        const ack = await post("/actions/ack", {
          runId,
          projectId,
          toolCallId,
          ...onEdit(action),
        });
        expect(ack.status).toBe(200);
      }
    }
    return { actions, events };
  }

  it("edits one shot, reads the canvas back and keeps the conversation", async () => {
    const { model, post } = createApp((step) =>
      step === 0
        ? {
            id: "edit",
            name: "edit_flow",
            input: { operations: [{ type: "update_node", nodeId: "n2", prompt: "Night, shot 3" }] },
          }
        : "<message>Shot 3 is now at night.</message>",
    );
    const { actions, events } = await drive(
      post,
      await post("/chat", body("Make shot 3 a night scene")),
      () => ({
        success: true,
        flowResult: {
          created: {},
          graph: {
            ...graph,
            nodes: [graph.nodes[0]!, { ...graph.nodes[1]!, prompt: "Night, shot 3" }],
          },
        },
      }),
    );

    expect(actions).toHaveLength(1);
    expect(actions[0]).toMatchObject({
      _type: "edit_flow",
      operations: [{ type: "update_node", nodeId: "node-3", prompt: "Night, shot 3" }],
      expectedRevisions: { "node-3": "r3" },
    });
    expect(events.at(-1)).toBe("done");
    const [first, second] = model.doStreamCalls.map((call) => JSON.stringify(call.prompt));
    expect(first).toContain("Shot 3");
    expect(first).not.toContain("node-3");
    expect(second).toContain("Applied");
    expect(second).toContain("Night, shot 3");
    const [run] = await db.select().from(agentRuns).where(eq(agentRuns.projectId, projectId));
    expect(run?.status).toBe("completed");
    const messages = await db
      .select()
      .from(agentMessages)
      .where(eq(agentMessages.projectId, projectId))
      .orderBy(asc(agentMessages.createdAt));
    expect(messages.map((message) => message.role)).toEqual(["user", "assistant"]);
    expect(messages[0]?.content).toMatchObject([
      { type: "text", content: "Make shot 3 a night scene", conversationLanguage: { tag: "en" } },
    ]);
    expect(JSON.stringify(messages[1]?.content)).toContain("Shot 3 is now at night.");
  });

  it("keeps a requested reply language when the next message is in another one", async () => {
    const { model, post } = createApp(() => "<message>好的，画布上有两个镜头。</message>");
    const edit = () => {
      throw new Error("No edit expected");
    };
    await drive(post, await post("/chat", body("Please reply in Chinese from now on")), edit);
    await drive(post, await post("/chat", body("What shots are on the canvas?")), edit);
    const last = JSON.stringify(model.doStreamCalls.at(-1)?.prompt.at(-1));
    expect(last).toContain("What shots are on the canvas?");
    expect(last).toContain("Response language: Chinese");
  });

  it("shows the model the current canvas after a rejected edit so it can retry", async () => {
    const edit = (id: string, prompt: string) => ({
      id,
      name: "edit_flow",
      input: { operations: [{ type: "update_node", nodeId: "n2", prompt }] },
    });
    const { model, post } = createApp((step) => {
      if (step === 0) return edit("first", "Night");
      if (step === 1) return edit("second", "User wording at night");
      return "<message>Shot 3 is now at night.</message>";
    });
    const userVersion = { ...graph.nodes[1]!, prompt: "User wording", revision: "r3b" };
    const changed = { ...graph, nodes: [graph.nodes[0]!, userVersion] };
    const { actions } = await drive(
      post,
      await post("/chat", body("Make shot 3 a night scene")),
      (action) =>
        action.expectedRevisions["node-3"] === "r3b"
          ? { success: true, flowResult: { created: {}, graph: changed } }
          : {
              success: false,
              error: "The user changed Shot 3 after you read it.",
              flowResult: { created: {}, graph: changed },
            },
    );
    expect(actions.map((action) => action.expectedRevisions)).toEqual([
      { "node-3": "r3" },
      { "node-3": "r3b" },
    ]);
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain("User wording");
  });

  it("never sends the browser an edit that deletes a node the user made", async () => {
    const { model, post } = createApp((step) =>
      step === 0
        ? {
            id: "delete",
            name: "edit_flow",
            input: { operations: [{ type: "remove_node", nodeId: "n1" }] },
          }
        : "<message>You can delete Shot 2 on the canvas.</message>",
    );
    const { actions } = await drive(post, await post("/chat", body("Delete shot 2")), () => {
      throw new Error("No edit expected");
    });
    expect(actions).toEqual([]);
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain("only the user can delete");
  });

  it("accepts null for unused fields and explains a missing required one", async () => {
    const unused = { refId: null, nodeType: null, source: null, target: null, title: null };
    const { model, post } = createApp((step) => {
      if (step > 1) return "<message>Done.</message>";
      return {
        id: `edit-${step}`,
        name: "edit_flow",
        input: {
          operations: [
            {
              ...unused,
              type: "update_node",
              nodeId: step === 0 ? null : "n1",
              text: null,
              prompt: "Night",
              column: null,
              row: null,
            },
          ],
        },
      };
    });
    const { actions } = await drive(post, await post("/chat", body("Make shot 2 night")), () => ({
      success: true,
      flowResult: { created: {}, graph },
    }));
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain("operations.0.nodeId");
    expect(actions.map((action) => action.operations)).toEqual([
      [{ type: "update_node", nodeId: "node-2", prompt: "Night" }],
    ]);
  });

  it("ends a scripted media edit on a single approval without generating", async () => {
    const { model, post } = createApp(() => ({
      id: "media",
      name: "edit_media",
      input: {
        edits: [
          { nodeId: "n1", operation: "remove-background", seconds: null },
          { nodeId: "n2", operation: "turnaround", factor: null },
        ],
        followUp: null,
      },
    }));
    const mediaGraph = {
      ...graph,
      nodes: graph.nodes.map((node) => ({
        ...node,
        mediaUrl: "https://img.berryon.ai/source.png",
      })),
    };
    const { actions } = await drive(
      post,
      await post("/chat", {
        ...body("Cut out shot 2 and make a three-view for shot 3"),
        graph: mediaGraph,
      }),
      () => ({
        success: true,
        flowResult: {
          created: {},
          graph: mediaGraph,
          run: { state: "awaiting_approval", nodeIds: ["node-2", "node-3"], totalMicroUsd: 100000 },
        },
      }),
    );
    expect(actions).toMatchObject([
      {
        _type: "request_flow_media",
        edits: [
          { nodeId: "node-2", operation: "remove-background" },
          { nodeId: "node-3", operation: "turnaround" },
        ],
      },
    ]);
    expect(model.doStreamCalls).toHaveLength(1);
    const stored = await db
      .select()
      .from(agentMessages)
      .where(eq(agentMessages.projectId, projectId));
    const reply = JSON.stringify(stored.map((message) => message.content));
    expect(reply).toContain("Editing starts once you approve");
    expect(reply).not.toContain("Shot 2, Shot 3");
  });

  it("ends the turn with a server-written notice once a run is requested", async () => {
    const { model, post } = createApp(() => ({
      id: "run",
      name: "run_nodes",
      input: { nodeIds: ["n2"], regenerate: null, followUp: null, note: "Removed the <b> actor." },
    }));
    await drive(post, await post("/chat", body("Generate shot 3")), () => ({
      success: true,
      flowResult: {
        created: {},
        graph,
        run: { state: "awaiting_approval", nodeIds: ["node-3"], totalMicroUsd: 90_000 },
      },
    }));
    expect(model.doStreamCalls).toHaveLength(1);
    const [run] = await db.select().from(agentRuns).where(eq(agentRuns.projectId, projectId));
    expect(run?.status).toBe("completed");
    const stored = await db
      .select()
      .from(agentMessages)
      .where(eq(agentMessages.projectId, projectId))
      .orderBy(asc(agentMessages.createdAt));
    const reply = JSON.stringify(stored[1]?.content);
    expect(reply).toContain("Generation starts once you approve");
    expect(reply).not.toContain("$");
    expect(reply).toContain("Removed the");
    expect(reply).not.toContain("<b>");
  });

  it("continues from a run report and stores it as a report, not as user words", async () => {
    const { model, post } = createApp(() => "<message>Shot 3 was blocked.</message>");
    const { message: _message, ...rest } = body("unused");
    const runReport = {
      type: "flow_run",
      followUp: "Generate the videos",
      nodes: [{ nodeId: "node-3", title: "Shot 3", result: "failed", error: "Blocked" }],
    };
    await drive(post, await post("/chat", { ...rest, runReport }), () => ({ success: true }));
    const prompt = JSON.stringify(model.doStreamCalls[0]?.prompt);
    expect(prompt).toContain("not a new user request");
    expect(prompt).toContain("n2");
    expect(prompt).toContain("Generate the videos");
    const [stored] = await db
      .select()
      .from(agentMessages)
      .where(eq(agentMessages.projectId, projectId))
      .orderBy(asc(agentMessages.createdAt));
    expect(stored?.content).toEqual([runReport]);
    expect((await post("/chat", { ...rest, message: "Both", runReport })).status).toBe(400);
    await drive(post, await post("/chat", body("Why did shot 3 fail?")), () => ({ success: true }));
    const later = JSON.stringify(model.doStreamCalls.at(-1)?.prompt);
    expect(later).toContain("Blocked");
    expect(later).not.toContain("Generate the videos");
  });

  it("records the resolved proposal before dispatch and continues a saved report once across tabs", async () => {
    const flag = env.FLOW_SERVER_RUNS;
    env.FLOW_SERVER_RUNS = "true";
    try {
      const { model, post } = createApp((step) =>
        step === 0
          ? {
              id: "plan",
              name: "run_nodes",
              input: { nodeIds: ["n2"], regenerate: true, followUp: "Check this shot" },
            }
          : "<message>Checked.</message>",
      );
      const { actions } = await drive(post, await post("/chat", body("Generate shot 3")), () => ({
        success: true,
        flowResult: {
          created: {},
          graph,
          run: { state: "awaiting_approval", nodeIds: ["node-3"], totalMicroUsd: 10 },
        },
      }));
      const proposal = actions[0] as unknown as RequestFlowRunAction;
      const [saved] = await db
        .select()
        .from(agentEvents)
        .where(eq(agentEvents.type, "flow_proposal"));
      expect(saved.payload).toEqual(proposal);
      expect((await listFlowRuns(owner, projectId)).proposal).toEqual(proposal);
      const id = randomUUID();
      await db.insert(flowRuns).values({
        id,
        userId: owner,
        projectId,
        groupId: flowProposalKey(proposal),
        approvalId: randomUUID(),
        commandHash: "test",
        approvedMicroUsd: 10,
        agent: { proposal, titles: {} },
        status: "completed",
        finishedAt: new Date(),
        dueAt: null,
      });
      await db.insert(agentMessages).values({
        id,
        userId: owner,
        projectId,
        role: "user",
        content: [
          {
            type: "flow_run",
            followUp: "Check this shot",
            automaticRedo: true,
            nodes: [{ nodeId: "node-3", title: "Shot 3", result: "succeeded" }],
          },
        ],
      });
      expect(model.doStreamCalls).toHaveLength(1);
      const send = () =>
        post("/chat", { projectId, clientSubmissionId: randomUUID(), graph, continueRunId: id });
      expect((await listFlowRuns(owner, projectId)).proposal).toBeUndefined();
      const other = await createTestUser();
      const foreign = await createTestProject(other.id);
      expect(
        (
          await post("/chat", {
            projectId: foreign.id,
            graph,
            clientSubmissionId: randomUUID(),
            continueRunId: id,
          })
        ).status,
      ).toBe(403);
      const [message] = await db.select().from(agentMessages).where(eq(agentMessages.id, id));
      expect(
        (
          await post("/chat", {
            projectId,
            graph,
            clientSubmissionId: randomUUID(),
            runReport: message.content[0],
          })
        ).status,
      ).toBe(400);
      await db
        .update(agentMessages)
        .set({
          content: [
            {
              type: "flow_run",
              nodes: [{ nodeId: "node-3", title: "Shot 3", result: "succeeded" }],
            },
          ],
        })
        .where(eq(agentMessages.id, id));
      expect((await send()).status).toBe(400);
      expect(model.doStreamCalls).toHaveLength(1);
      await db
        .update(agentMessages)
        .set({ content: message.content })
        .where(eq(agentMessages.id, id));
      const editReport = {
        type: "flow_run",
        nodes: [
          {
            nodeId: "node-3",
            title: "Upscale",
            operation: "upscale",
            result: "failed",
            error: "x",
          },
        ],
      };
      const edited = await post("/chat", {
        projectId,
        graph,
        clientSubmissionId: randomUUID(),
        runReport: editReport,
      });
      expect(edited.status).toBe(200);
      await edited.text();
      model.doStreamCalls.pop();
      await db.delete(agentMessages).where(sql`content->0->'nodes'->0->>'operation' is not null`);
      const responses = await Promise.all([send(), send()]);
      const bodies = await Promise.all(responses.map((r) => r.text()));
      expect(bodies.filter((b) => b.includes('"duplicate":true'))).toHaveLength(1);
      expect(model.doStreamCalls).toHaveLength(2);
      expect(
        JSON.stringify(model.doStreamCalls[1].prompt).match(/Automatic canvas report/g),
      ).toHaveLength(1);
      expect(
        (await db.select().from(agentMessages)).filter((m) => m.content[0]?.type === "flow_run"),
      ).toHaveLength(1);
      expect((await db.select().from(flowRuns))[0].continued).toBe(true);
    } finally {
      env.FLOW_SERVER_RUNS = flag;
    }
  });

  describe("film scenarios", () => {
    const clips: FlowAgentGraph["nodes"] = ["Pier", "Boat"].map((title) => ({
      id: title.toLowerCase(),
      type: "video",
      title,
      revision: "r",
      mediaUrl: "https://img.berryon.ai/clip.mp4",
    }));
    const film: NonNullable<FlowAgentGraph["film"]> = {
      revision: "cut1",
      transition: "cut",
      captions: true,
      musicVolume: 0.4,
      shotAudioVolume: 0.3,
      duckMusic: true,
      shots: clips.map(({ id }) => ({ nodeId: id, trimStart: 0, trimEnd: 12, sourceSeconds: 12 })),
    };
    const canvas = { ...graph, nodes: clips, film };
    const lines = [
      { shot: "n1", text: "The pier is quiet." },
      { shot: "n2", text: "We head out." },
    ];
    const resolved = lines.map(({ text }, index) => ({ nodeId: clips[index]!.id, text }));
    const run = { state: "awaiting_approval" as const, nodeIds: ["audio"], totalMicroUsd: 10 };

    it("cuts to 20 s with voice and music, saves one proposal and ends the turn", async () => {
      const flag = env.FLOW_SERVER_RUNS;
      env.FLOW_SERVER_RUNS = "true";
      try {
        const { model, post } = createApp((step) => {
          if (step === 0)
            return { id: "cut", name: "edit_film", input: { shots: [{ shot: "n2", end: 8 }] } };
          if (step === 1)
            return {
              id: "audio",
              name: "request_film_audio",
              input: {
                lines,
                voice: "Calm_Woman",
                music: { description: "Quiet strings", seconds: null, instrumental: null },
                note: "The film is now 20 seconds.",
                followUp: null,
              },
            };
          return "<message>Unexpected extra turn.</message>";
        });
        const cut = {
          ...canvas,
          film: {
            ...film,
            revision: "cut2",
            shots: [film.shots[0]!, { ...film.shots[1]!, trimEnd: 8 }],
          },
        };
        const { actions, events } = await drive<EditFilmAction | RequestFilmAudioAction>(
          post,
          await post("/chat", { ...body("Cut to 20 seconds with voice and music"), graph: canvas }),
          (action) => ({
            success: true,
            flowResult: {
              graph: cut,
              created: {},
              ...(action._type === "request_film_audio" && { run }),
            },
          }),
        );
        expect(actions).toMatchObject([
          {
            _type: "edit_film",
            expectedRevision: "cut1",
            edit: { shots: [{ nodeId: "pier" }, { nodeId: "boat", trimEnd: 8 }] },
          },
          {
            _type: "request_film_audio",
            expectedRevision: "cut2",
            lines: resolved,
            voice: { voiceId: "Calm_Woman" },
            music: { durationSeconds: 20, instrumental: true },
          },
        ]);
        expect(events.at(-1)).toBe("done");
        expect(model.doStreamCalls).toHaveLength(2);
        expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toMatch(/totalSeconds\\?":20/);
        const saved = await db
          .select()
          .from(agentEvents)
          .where(eq(agentEvents.type, "flow_proposal"));
        expect(saved).toHaveLength(1);
        expect(
          agentEventSchema.parse({ ...saved[0], createdAt: saved[0]!.createdAt.toISOString() })
            .payload,
        ).toEqual(actions[1]);
        const messages = await db
          .select()
          .from(agentMessages)
          .where(eq(agentMessages.role, "assistant"));
        const reply = JSON.stringify(messages[0]?.content);
        expect(reply).toContain("The film is now 20 seconds.");
        expect(reply).toContain("Generation starts once you approve");
      } finally {
        env.FLOW_SERVER_RUNS = flag;
      }
    });

    it.each([
      [
        "Shorten shot 2",
        { shots: [{ shot: "n2", end: 4 }] },
        { shots: [{ nodeId: "pier" }, { nodeId: "boat", trimEnd: 4 }] },
      ],
      [
        "Swap order",
        { shots: [{ shot: "n2" }, { shot: "n1" }] },
        { shots: [{ nodeId: "boat" }, { nodeId: "pier" }] },
      ],
      ["No captions", { captions: false }, { captions: false }],
    ] as const)("%s is a single free edit", async (message, input, edit) => {
      const { model, post } = createApp((step) =>
        step === 0
          ? { id: "cut", name: "edit_film", input }
          : "<message>Updated the cut.</message>",
      );
      const { actions } = await drive<EditFilmAction>(
        post,
        await post("/chat", { ...body(message), graph: canvas }),
        () => ({ success: true, flowResult: { graph: canvas, created: {} } }),
      );
      expect(actions).toMatchObject([{ _type: "edit_film", edit }]);
      expect(model.doStreamCalls).toHaveLength(2);
      expect(
        await db.select().from(agentEvents).where(eq(agentEvents.type, "flow_proposal")),
      ).toHaveLength(0);
    });

    it.each([
      [
        "Other music",
        { music: { description: "Brass" } },
        { lines: [], music: { description: "Brass", durationSeconds: 24, instrumental: true } },
      ],
      [
        "Other voice",
        { voice: "Deep_Voice_Man", lines },
        { lines: resolved, voice: { voiceId: "Deep_Voice_Man" } },
      ],
      [
        "One failed line",
        { lines: [lines[1]], note: "The Boat voiceover failed. The film still works." },
        { lines: [resolved[1]], voice: { voiceId: "Calm_Woman" } },
      ],
    ] as const)("%s requests only changed audio", async (message, input, expected) => {
      const previous = {
        ...canvas,
        film: {
          ...film,
          music: "Piano",
          voice: { model: "minimax-speech-2.8" as const, voiceId: "Calm_Woman", speed: 1 },
          shots: film.shots.map((shot, i) => ({ ...shot, narration: lines[i]!.text })),
        },
      };
      const { model, post } = createApp((step) =>
        step === 0
          ? { id: "audio", name: "request_film_audio", input }
          : "<message>Unexpected extra turn.</message>",
      );
      const failed = message === "One failed line";
      const flag = env.FLOW_SERVER_RUNS;
      env.FLOW_SERVER_RUNS = "false";
      try {
        const request = failed
          ? {
              projectId,
              clientSubmissionId: randomUUID(),
              runReport: {
                type: "flow_run",
                nodes: [
                  { nodeId: "voice-pier", title: "Pier voiceover", result: "succeeded" },
                  {
                    nodeId: "voice-boat",
                    title: "Boat voiceover",
                    result: "failed",
                    error: "Timeout",
                  },
                ],
              },
            }
          : body(message);
        const { actions } = await drive<RequestFilmAudioAction>(
          post,
          await post("/chat", { ...request, graph: previous }),
          () => ({ success: true, flowResult: { graph: previous, created: {}, run } }),
        );
        expect(actions).toMatchObject([{ _type: "request_film_audio", ...expected }]);
        if (!("music" in expected)) expect(actions[0]).not.toHaveProperty("music");
        if (failed)
          expect(JSON.stringify(model.doStreamCalls[0]?.prompt)).toContain("Boat voiceover");
        expect(model.doStreamCalls).toHaveLength(1);
      } finally {
        env.FLOW_SERVER_RUNS = flag;
      }
    });
  });

  it("shows the model the picture it asked for without storing it", async () => {
    const picture = Buffer.from("picture-bytes");
    const { model, post } = createApp(
      (step) =>
        step < 2
          ? {
              id: `look-${step}`,
              name: step === 0 ? "inspect_media" : "read_flow",
              input: { nodeIds: ["n1"] },
            }
          : "<message>Shot 2 shows a red coat.</message>",
      async () => picture,
    );
    const seen = {
      ...graph,
      nodes: [{ ...graph.nodes[0]!, mediaUrl: "https://img.berryon.ai/a.png" }, graph.nodes[1]!],
    };
    await drive(post, await post("/chat", { ...body("What is in shot 2?"), graph: seen }), () => ({
      success: true,
    }));
    const files = model.doStreamCalls.map(({ prompt }) =>
      prompt.flatMap((message) =>
        typeof message.content === "string"
          ? []
          : message.content.filter((part) => part.type === "file"),
      ),
    );
    expect(files.map((parts) => parts.length)).toEqual([0, 1, 1]);
    expect(JSON.stringify(model.doStreamCalls[1]?.prompt)).toContain("n1 (image)");
    const stored = JSON.stringify([
      await db.select().from(agentMessages),
      await db.select().from(agentEvents),
      await db.select().from(agentRuns),
    ]);
    expect(stored).not.toContain(picture.toString("base64"));
    expect(stored).toContain("red coat");
  });

  it("runs one submission once", async () => {
    const { model, post } = createApp(() => "<message>Hello.</message>");
    const request = body("Hello");
    await drive(post, await post("/chat", request), () => ({ success: true }));
    const repeated = await post("/chat", request);
    expect(await repeated.json()).toMatchObject({ data: { duplicate: true, status: "completed" } });
    expect(model.doStreamCalls).toHaveLength(1);
  });

  it("refuses other projects, other editors and an empty balance before any model call", async () => {
    const { model, post } = createApp(() => "<message>Hello.</message>");
    await createTestUser({ id: "someone-else" });
    const foreign = await createTestProject("someone-else");
    expect((await post("/chat", { ...body("Hi"), projectId: foreign.id })).status).toBe(403);
    const design = await createTestProject(owner);
    expect((await post("/chat", { ...body("Hi"), projectId: design.id })).status).toBe(400);
    await db.execute(`update "user" set balance_micro_usd = 0 where id = '${owner}'`);
    expect((await post("/chat", body("Hi"))).status).toBe(402);
    expect(model.doStreamCalls).toHaveLength(0);
    expect(await db.select().from(agentEvents)).toHaveLength(0);
  });

  it("accepts a flow result only for a flow edit", async () => {
    const { post } = createApp(() => "<message>Hello.</message>");
    const runId = randomUUID();
    await db.insert(agentRuns).values({ id: runId, projectId, userId: owner, model: "mock" });
    await db.insert(agentEvents).values({
      runId,
      projectId,
      userId: owner,
      type: "tool_call",
      payload: { toolCallId: "move", toolName: "move_shape", mutatesCanvas: true },
    });
    const response = await post("/actions/ack", {
      runId,
      projectId,
      toolCallId: "move",
      success: true,
      flowResult: { created: {}, graph },
    });
    expect(response.status).toBe(400);
  });
});
