import type { AgentEvent, AgentMessageSegment } from "./agent";

const RUN_ID = "run-display-contract";
const CREATED_AT = "2026-06-01T04:00:00.000Z";
export const agentDisplaySunscreenFixtureUrl = `data:image/svg+xml,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <rect width="1200" height="900" fill="#d9f1ff"/>
  <path d="M0 570c180-46 338-38 474 24 158 71 349 54 526 8 72-19 137-26 200-18v316H0z" fill="#f5d98d"/>
  <path d="M0 514c180-58 314-19 453-40 178-27 317-139 527-82 86 23 151 60 220 105v159H0z" fill="#78d4df" opacity=".82"/>
  <circle cx="928" cy="158" r="92" fill="#fff1b8"/>
  <g filter="drop-shadow(0 32px 28px rgb(111 81 38 / .26))">
    <rect x="510" y="196" width="180" height="110" rx="34" fill="#b88d45"/>
    <rect x="468" y="282" width="264" height="458" rx="66" fill="#fbf3df"/>
    <rect x="538" y="394" width="124" height="48" rx="24" fill="#191919"/>
    <text x="600" y="426" text-anchor="middle" font-family="Arial,sans-serif" font-size="25" font-weight="700" fill="#fff">SPF 50+</text>
    <text x="600" y="492" text-anchor="middle" font-family="Arial,sans-serif" font-size="58" font-weight="800" fill="#a5772f">SUN</text>
    <text x="600" y="538" text-anchor="middle" font-family="Arial,sans-serif" font-size="32" font-weight="700" fill="#191919">SHIELD</text>
    <path d="M600 576l18 42 45 5-34 30 10 45-39-24-39 24 10-45-34-30 45-5z" fill="#d69b35"/>
  </g>
</svg>
`)}`;

function eventBase(id: string) {
  return {
    id,
    runId: RUN_ID,
    createdAt: CREATED_AT,
  };
}

export const agentDisplayMessageFixtures = {
  assistantTextOnly: [
    {
      type: "text",
      content: "可以，我们先梳理 3 个视觉方向，再决定是否生成图片。",
    },
  ],
  imageGenerationQueued: [
    {
      type: "text",
      content: "我会先生成一张产品主视觉。",
    },
    {
      type: "generation_task",
      taskId: "11111111-1111-4111-8111-111111111111",
      mediaType: "image",
      status: "queued",
      prompt: "Premium sunscreen bottle on a sunlit beach",
      aspectRatio: "1:1",
      name: "防晒品牌主视觉",
    },
  ],
  imageGenerationRunning: [
    {
      type: "generation_task",
      taskId: "22222222-2222-4222-8222-222222222222",
      mediaType: "image",
      status: "running",
      prompt: "Minimal sunscreen product still life",
      aspectRatio: "4:3",
    },
  ],
  imageGenerationSucceeded: [
    {
      type: "text",
      content: "这张会更明确体现防晒属性。",
    },
    {
      type: "generation_task",
      taskId: "33333333-3333-4333-8333-333333333333",
      mediaType: "image",
      status: "succeeded",
      prompt: "Premium sunscreen bottle with SPF 50+ label",
      aspectRatio: "1:1",
      results: [
        {
          mediaId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          url: agentDisplaySunscreenFixtureUrl,
          mediaType: "image",
          width: 1200,
          height: 900,
        },
      ],
    },
  ],
  imageGenerationBatchSucceeded: [
    {
      type: "generation_task",
      taskId: "66666666-6666-4666-8666-666666666666",
      mediaType: "image",
      status: "succeeded",
      prompt: "Three cohesive sunscreen campaign directions",
      aspectRatio: "4:3",
      results: [
        {
          mediaId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          url: agentDisplaySunscreenFixtureUrl,
          mediaType: "image",
          width: 1200,
          height: 900,
        },
        {
          mediaId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          url: agentDisplaySunscreenFixtureUrl,
          mediaType: "image",
          width: 1200,
          height: 900,
        },
        {
          mediaId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          url: agentDisplaySunscreenFixtureUrl,
          mediaType: "image",
          width: 1200,
          height: 900,
        },
      ],
    },
  ],
  videoGenerationSucceeded: [
    {
      type: "generation_task",
      taskId: "44444444-4444-4444-8444-444444444444",
      mediaType: "video",
      status: "succeeded",
      prompt: "Sunscreen bottle rotating on a bright beach",
      aspectRatio: "16:9",
      results: [
        {
          mediaId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          url: "https://cdn.berryon.art/agent-fixtures/sunscreen.mp4",
          mediaType: "video",
        },
      ],
    },
  ],
  generationFailed: [
    {
      type: "generation_task",
      taskId: "55555555-5555-4555-8555-555555555555",
      mediaType: "image",
      status: "failed",
      prompt: "Luxury sunscreen product campaign image",
      error: "生成服务暂时不可用，请稍后重试。",
    },
  ],
  generationSubmissionError: [
    {
      type: "text",
      content: "我准备生成图片，但任务提交失败了。",
    },
    {
      type: "action",
      action: {
        type: "generate_image",
        label: "生成图片",
        status: "error",
        error: "generation queue unavailable",
      },
    },
  ],
} satisfies Record<string, AgentMessageSegment[]>;

export const agentDisplayEventFixtures = {
  confirmationRequest: {
    ...eventBase("event-confirmation-request"),
    type: "confirmation_request",
    payload: {
      confirmationId: "66666666-6666-4666-8666-666666666666",
      status: "pending",
      toolCallId: "toolu_delete_logo",
      toolName: "delete_shape",
      toolInput: { shapeId: "shape:logo-old" },
      title: "确认删除",
      message: "要删除画布上的旧 logo 吗？",
      destructive: true,
    },
  },
  rawToolCall: {
    ...eventBase("event-tool-call"),
    type: "tool_call",
    payload: {
      toolCallId: "toolu_arrange_1",
      toolName: "arrange_shapes",
      input: { layout: "grid", gap: 24 },
      mutatesCanvas: true,
    },
  },
  generationToolStatus: {
    ...eventBase("event-generation-tool-status"),
    type: "tool_status",
    payload: {
      toolCallId: "toolu_generate_image",
      toolName: "generate_image",
      status: "success",
      labelKey: "agentEvents.tool.generateImage",
      taskId: "33333333-3333-4333-8333-333333333333",
      costsCredits: true,
    },
  },
  mediaResult: {
    ...eventBase("event-media-result"),
    type: "media_result",
    payload: {
      mediaType: "image",
      url: agentDisplaySunscreenFixtureUrl,
      taskId: "33333333-3333-4333-8333-333333333333",
      mediaId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      prompt: "Premium sunscreen bottle with SPF 50+ label",
      width: 1024,
      height: 1024,
      name: "防晒品牌主视觉",
    },
  },
  repeatedCanvasActions: [
    {
      ...eventBase("event-canvas-arrange-1"),
      type: "canvas_change",
      payload: {
        action: "arrange",
        shapeIds: ["shape:image-1", "shape:image-2"],
        summary: "排列 2 个图形",
      },
    },
    {
      ...eventBase("event-canvas-arrange-2"),
      type: "canvas_change",
      payload: {
        action: "arrange",
        shapeIds: ["shape:image-3", "shape:image-4"],
        summary: "排列 2 个图形",
      },
    },
    {
      ...eventBase("event-canvas-arrange-3"),
      type: "canvas_change",
      payload: {
        action: "arrange",
        shapeIds: ["shape:image-5"],
        summary: "排列 1 个图形",
      },
    },
  ],
} satisfies {
  confirmationRequest: AgentEvent;
  rawToolCall: AgentEvent;
  generationToolStatus: AgentEvent;
  mediaResult: AgentEvent;
  repeatedCanvasActions: AgentEvent[];
};
