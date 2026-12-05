import { describe, expect, it } from "vitest";
import {
  createLegacyNodeFlowDocument,
  createNodeFlowDocument,
  migrateNodeFlowDocument,
  NODE_FLOW_MUSIC_TRACKS,
  NODE_FLOW_SHOT_SIZES,
  type NodeFlowDocument,
  type NodeFlowNode,
  type NodeFlowTimeline,
  type NodeFlowTimelineAudio,
  type NodeFlowTimelineShot,
  nodeFlowDocumentSchema,
  nodeFlowTimelineSchema,
} from "./node-flow";

function mediaNode(id: string, type: NodeFlowNode["type"] = "image"): NodeFlowNode {
  return {
    id,
    type,
    position: { x: 0, y: 0 },
    title: "",
    media: null,
    draft: { prompt: "", count: 1 },
    origin: null,
  };
}

function timelineDocument(timeline?: NodeFlowTimeline): NodeFlowDocument {
  const document = createNodeFlowDocument();
  document.nodes = [
    mediaNode("shot-a", "video"),
    mediaNode("shot-b", "video"),
    mediaNode("still", "image"),
  ];
  return timeline === undefined ? document : { ...document, timeline };
}

function timelineIssuePaths(document: NodeFlowDocument): string[] {
  const parsed = nodeFlowDocumentSchema.safeParse(document);
  if (parsed.success) return [];
  return parsed.error.issues
    .filter((issue) => issue.path[0] === "timeline")
    .map((issue) => issue.path.join("."));
}

describe("optional node flow timeline", () => {
  it("keeps documents without a timeline backward compatible", () => {
    const document = timelineDocument();
    expect(document).not.toHaveProperty("timeline");
    expect(nodeFlowDocumentSchema.parse(document)).toEqual(document);
    const serialized = JSON.stringify(document);
    expect(JSON.stringify(nodeFlowDocumentSchema.parse(JSON.parse(serialized)))).toBe(serialized);
  });

  it("accepts an ordered timeline with trims and a transition", () => {
    const timeline: NodeFlowTimeline = {
      shots: [{ nodeId: "shot-b", trimStart: 0.5, trimEnd: 3.5 }, { nodeId: "shot-a" }],
      transition: "fade",
    };
    const document = timelineDocument(timeline);
    expect(nodeFlowDocumentSchema.parse(document)).toEqual(document);
    expect(nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(document)))).toEqual(document);
  });

  it("allows a timeline that covers only part of the video nodes", () => {
    const document = timelineDocument({ shots: [{ nodeId: "shot-a" }], transition: "cut" });
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(true);
  });

  it("rejects shots that are missing, non-video or duplicated", () => {
    const cases: Array<[NodeFlowTimelineShot[], string]> = [
      [[{ nodeId: "missing" }], "timeline.shots.0"],
      [[{ nodeId: "still" }], "timeline.shots.0"],
      [[{ nodeId: "shot-a" }, { nodeId: "shot-a" }], "timeline.shots.1"],
    ];
    for (const [shots, issuePath] of cases) {
      const document = timelineDocument({ shots, transition: "cut" });
      expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(false);
      expect(timelineIssuePaths(document)).toContain(issuePath);
    }
  });

  it("rejects a reversed or empty trim window and bounds trim values", () => {
    for (const shot of [
      { nodeId: "shot-a", trimStart: 2, trimEnd: 2 },
      { nodeId: "shot-a", trimStart: 3, trimEnd: 2 },
      { nodeId: "shot-a", trimStart: -1 },
      { nodeId: "shot-a", trimEnd: 0 },
      { nodeId: "shot-a", trimEnd: Number.POSITIVE_INFINITY },
    ]) {
      expect(
        nodeFlowDocumentSchema.safeParse(timelineDocument({ shots: [shot], transition: "cut" }))
          .success,
      ).toBe(false);
    }

    // One-sided trims are legal: the editor fills the missing edge from the source duration.
    for (const shot of [
      { nodeId: "shot-a", trimStart: 2 },
      { nodeId: "shot-a", trimEnd: 3 },
      { nodeId: "shot-a", trimStart: 0, trimEnd: 0.5 },
    ] satisfies NodeFlowTimelineShot[]) {
      expect(
        nodeFlowDocumentSchema.safeParse(timelineDocument({ shots: [shot], transition: "cut" }))
          .success,
      ).toBe(true);
    }
  });

  it("bounds the timeline size and rejects unknown fields or transitions", () => {
    const hundredShots = Array.from({ length: 100 }, (_, index) => `shot-${index}`);
    const document = timelineDocument({
      shots: hundredShots.map((nodeId) => ({ nodeId })),
      transition: "cut",
    });
    document.nodes = hundredShots.map((id) => mediaNode(id, "video"));
    expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(true);

    const tooMany = timelineDocument({
      shots: [...hundredShots, "shot-100"].map((nodeId) => ({ nodeId })),
      transition: "cut",
    });
    tooMany.nodes = [...hundredShots, "shot-100"].map((id) => mediaNode(id, "video"));
    expect(nodeFlowDocumentSchema.safeParse(tooMany).success).toBe(false);

    for (const timeline of [
      { shots: [], transition: "cut" },
      { shots: [{ nodeId: "shot-a" }], transition: "dissolve" },
      { shots: [{ nodeId: "shot-a" }], transition: "cut", extra: true },
      { shots: [{ nodeId: "shot-a", extra: true }], transition: "cut" },
    ]) {
      const invalid = timelineDocument(timeline as unknown as NodeFlowTimeline);
      expect(nodeFlowDocumentSchema.safeParse(invalid).success).toBe(false);
    }
  });

  it("parsing a timeline leaves every other document field untouched", () => {
    const document = timelineDocument({
      shots: [{ nodeId: "shot-a", trimStart: 1, trimEnd: 2 }],
      transition: "cut",
    });
    document.revision = 7;
    document.viewport = { x: 12, y: -3, zoom: 0.5 };
    const parsed = nodeFlowDocumentSchema.parse(document);
    expect(parsed.nodes).toEqual(document.nodes);
    expect(parsed.edges).toEqual(document.edges);
    expect(parsed.runs).toEqual(document.runs);
    expect(parsed.viewport).toEqual(document.viewport);
    expect(parsed.revision).toBe(document.revision);
    expect(parsed.timeline).toEqual(document.timeline);
  });

  it("exposes a standalone timeline schema with strict bounds", () => {
    expect(nodeFlowTimelineSchema.safeParse({ shots: [], transition: "cut" }).success).toBe(false);
    expect(
      nodeFlowTimelineSchema.safeParse({
        shots: [{ nodeId: "shot" }],
        transition: "dissolve",
      }).success,
    ).toBe(false);
    expect(
      nodeFlowTimelineSchema.safeParse({
        shots: [{ nodeId: "shot" }],
        transition: "cut",
        extra: true,
      }).success,
    ).toBe(false);
    expect(
      nodeFlowTimelineSchema.safeParse({
        shots: [{ nodeId: "shot", trimStart: -0.1 }],
        transition: "cut",
      }).success,
    ).toBe(false);
    // Trim ordering is a document-level rule (it needs the timeline as a whole), so the shape
    // schema alone accepts equality while the document schema rejects it.
    expect(
      nodeFlowTimelineSchema.safeParse({
        shots: [{ nodeId: "shot", trimStart: 1, trimEnd: 1 }],
        transition: "cut",
      }).success,
    ).toBe(true);
    expect(
      nodeFlowTimelineSchema.safeParse({
        shots: [{ nodeId: "shot", trimStart: 1, trimEnd: 1.5 }],
        transition: "fade",
      }).success,
    ).toBe(true);
  });

  it("accepts optional narration up to 300 characters and keeps old shots unchanged", () => {
    const narrated = timelineDocument({
      shots: [{ nodeId: "shot-a", narration: "  Opening narration  " }],
      transition: "cut",
    });
    expect(nodeFlowDocumentSchema.parse(narrated)).toEqual(narrated);
    expect(
      nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(narrated))).timeline?.shots[0],
    ).toEqual({ nodeId: "shot-a", narration: "  Opening narration  " });

    const atLimit = timelineDocument({
      shots: [{ nodeId: "shot-a", narration: "字".repeat(300) }],
      transition: "cut",
    });
    expect(nodeFlowDocumentSchema.safeParse(atLimit).success).toBe(true);
    const overLimit = timelineDocument({
      shots: [{ nodeId: "shot-a", narration: "字".repeat(301) }],
      transition: "cut",
    });
    expect(nodeFlowDocumentSchema.safeParse(overLimit).success).toBe(false);

    // A timeline saved before narration existed still parses and gains no narration key.
    const legacy = timelineDocument({
      shots: [{ nodeId: "shot-a", trimStart: 0.5 }],
      transition: "fade",
    });
    const parsed = nodeFlowDocumentSchema.parse(legacy);
    expect(parsed.timeline?.shots[0]).toEqual({ nodeId: "shot-a", trimStart: 0.5 });
    expect(parsed.timeline?.shots[0]).not.toHaveProperty("narration");

    for (const narration of [null, 42, ["text"]]) {
      const invalid = timelineDocument({
        shots: [{ nodeId: "shot-a", narration } as unknown as NodeFlowTimelineShot],
        transition: "cut",
      });
      expect(nodeFlowDocumentSchema.safeParse(invalid).success).toBe(false);
    }
  });

  it("accepts bounded audio settings and keeps pre-audio timelines unchanged", () => {
    expect([...NODE_FLOW_MUSIC_TRACKS]).toEqual([
      "none",
      "rain-ambient",
      "soft-pulse",
      "night-air",
    ]);

    const validAudios: NodeFlowTimelineAudio[] = [
      {},
      { musicTrack: "rain-ambient" },
      { musicTrack: "none", musicVolume: 0, shotAudioVolume: 1, duckMusic: false },
      { musicVolume: 1, shotAudioVolume: 0, duckMusic: true },
    ];
    for (const audio of validAudios) {
      const document = timelineDocument({
        shots: [{ nodeId: "shot-a" }],
        transition: "cut",
        audio,
      });
      expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(true);
      expect(nodeFlowDocumentSchema.parse(document)).toEqual(document);
      expect(nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(document)))).toEqual(document);
    }

    // Timelines persisted before audio existed still parse and gain no audio key.
    const legacy = timelineDocument({ shots: [{ nodeId: "shot-a" }], transition: "fade" });
    expect(nodeFlowDocumentSchema.parse(legacy).timeline).not.toHaveProperty("audio");

    for (const audio of [
      { musicTrack: "jazz" },
      { musicVolume: -0.1 },
      { musicVolume: 1.1 },
      { shotAudioVolume: 2 },
      { duckMusic: "yes" },
      { extra: true },
    ]) {
      const invalid = timelineDocument({
        shots: [{ nodeId: "shot-a" }],
        transition: "cut",
        audio: audio as never,
      });
      expect(nodeFlowDocumentSchema.safeParse(invalid).success).toBe(false);
    }
  });

  it("accepts optional voiceover and custom music fields within their bounds", () => {
    const voiceoverUrl = `https://cdn.example.com/voice/${"x".repeat(400)}.mp3`;
    const musicUrl = "https://cdn.example.com/music/theme.mp3";
    const document = timelineDocument({
      shots: [
        {
          nodeId: "shot-a",
          voiceoverUrl,
          voiceoverName: "Take one",
        },
        { nodeId: "shot-b" },
      ],
      transition: "cut",
      audio: {
        musicTrack: "none",
        musicUrl,
        musicName: "Custom theme",
      },
    });
    expect(nodeFlowDocumentSchema.parse(document)).toEqual(document);
    expect(nodeFlowDocumentSchema.parse(JSON.parse(JSON.stringify(document)))).toEqual(document);

    // Length bounds: 2048/120 are accepted, one over is rejected, and empty strings fail min(1).
    const atLimit = timelineDocument({
      shots: [
        {
          nodeId: "shot-a",
          voiceoverUrl: `https://cdn.example.com/${"y".repeat(2048 - 26)}`,
          voiceoverName: "n".repeat(120),
        },
      ],
      transition: "cut",
      audio: {
        musicUrl: `https://cdn.example.com/${"z".repeat(2048 - 26)}`,
        musicName: "m".repeat(120),
      },
    });
    expect(nodeFlowDocumentSchema.safeParse(atLimit).success).toBe(true);

    for (const patch of [
      { shots: [{ nodeId: "shot-a", voiceoverUrl: "v".repeat(2049) }] },
      { shots: [{ nodeId: "shot-a", voiceoverName: "n".repeat(121) }] },
      { shots: [{ nodeId: "shot-a", voiceoverUrl: "" }] },
      { shots: [{ nodeId: "shot-a", voiceoverName: "" }] },
      { shots: [{ nodeId: "shot-a" }], audio: { musicUrl: "m".repeat(2049) } },
      { shots: [{ nodeId: "shot-a" }], audio: { musicName: "m".repeat(121) } },
      { shots: [{ nodeId: "shot-a" }], audio: { musicUrl: "" } },
    ]) {
      const invalid = timelineDocument({ transition: "cut", ...patch } as NodeFlowTimeline);
      expect(nodeFlowDocumentSchema.safeParse(invalid).success).toBe(false);
    }

    // The schema only bounds length; the web layer decides which URLs are acceptable to persist.
    const relative = timelineDocument({
      shots: [{ nodeId: "shot-a", voiceoverUrl: "relative/voice.mp3" }],
      transition: "cut",
    });
    expect(nodeFlowDocumentSchema.safeParse(relative).success).toBe(true);

    // Pre-voiceover timelines still parse and gain no new keys.
    const legacy = timelineDocument({ shots: [{ nodeId: "shot-a" }], transition: "fade" });
    const parsed = nodeFlowDocumentSchema.parse(legacy);
    expect(parsed.timeline?.shots[0]).not.toHaveProperty("voiceoverUrl");
    expect(parsed.timeline?.shots[0]).not.toHaveProperty("voiceoverName");
    expect(parsed.timeline).not.toHaveProperty("audio");
  });

  it("accepts optional storyboard shot size and dialogue fields", () => {
    expect([...NODE_FLOW_SHOT_SIZES]).toEqual([
      "wide",
      "medium",
      "close-up",
      "extreme-close-up",
      "detail",
      "other",
    ]);

    for (const shotSize of NODE_FLOW_SHOT_SIZES) {
      const document = timelineDocument({
        shots: [{ nodeId: "shot-a", shotSize, dialogue: "Line one\nLine two" }],
        transition: "cut",
      });
      expect(nodeFlowDocumentSchema.safeParse(document).success).toBe(true);
      expect(nodeFlowDocumentSchema.parse(document)).toEqual(document);
    }

    const atLimit = timelineDocument({
      shots: [{ nodeId: "shot-a", dialogue: "字".repeat(500) }],
      transition: "cut",
    });
    expect(nodeFlowDocumentSchema.safeParse(atLimit).success).toBe(true);
    const overLimit = timelineDocument({
      shots: [{ nodeId: "shot-a", dialogue: "字".repeat(501) }],
      transition: "cut",
    });
    expect(nodeFlowDocumentSchema.safeParse(overLimit).success).toBe(false);

    for (const shot of [
      { nodeId: "shot-a", shotSize: "zoom" },
      { nodeId: "shot-a", shotSize: "" },
      { nodeId: "shot-a", dialogue: 42 },
    ]) {
      const invalid = timelineDocument({
        shots: [shot as never],
        transition: "cut",
      });
      expect(nodeFlowDocumentSchema.safeParse(invalid).success).toBe(false);
    }

    // Pre-storyboard timelines still parse and gain no new keys.
    const legacy = timelineDocument({ shots: [{ nodeId: "shot-a" }], transition: "fade" });
    const parsed = nodeFlowDocumentSchema.parse(legacy);
    expect(parsed.timeline?.shots[0]).not.toHaveProperty("shotSize");
    expect(parsed.timeline?.shots[0]).not.toHaveProperty("dialogue");
  });

  it("keeps legacy v1 documents timeline-free after migration", () => {
    const migrated = migrateNodeFlowDocument(createLegacyNodeFlowDocument());
    expect(migrated).not.toHaveProperty("timeline");
    expect(nodeFlowDocumentSchema.safeParse(migrated).success).toBe(true);
  });
});
