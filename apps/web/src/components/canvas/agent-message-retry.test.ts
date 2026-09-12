import assert from "node:assert/strict";
import test from "node:test";
import type { ChatMessage } from "@/stores/use-agent-store";
import { getAgentRetryContent } from "./agent-message-retry";

test("retry replays the preceding user turn with references in order", () => {
  const messages: ChatMessage[] = [
    {
      id: "user-1",
      role: "user",
      mode: "agent",
      timestamp: 1,
      segments: [
        {
          type: "skill",
          skill: { id: "photo-to-crayon", title: "Crayon", description: "Effect", version: "old" },
        },
        { type: "text", content: "Keep the bottle, " },
        {
          type: "references",
          items: [
            {
              id: "reference-1",
              source: "attached",
              mediaType: "image",
              url: "https://img.berryon.art/reference.png",
              label: "Bottle",
            },
          ],
        },
        { type: "text", content: " and warm the liquid color." },
      ],
    },
    {
      id: "assistant-1",
      role: "assistant",
      mode: "agent",
      timestamp: 2,
      segments: [
        {
          type: "error",
          message: "This turn did not finish.",
          code: "AGENT_RUNTIME_TIMEOUT",
          retryable: true,
        },
      ],
    },
  ];

  assert.deepEqual(getAgentRetryContent(messages, 1), [
    { type: "skill", skillId: "photo-to-crayon" },
    { type: "text", content: "Keep the bottle, " },
    {
      type: "references",
      items: [
        {
          id: "reference-1",
          url: "https://img.berryon.art/reference.png",
          label: "Bottle",
        },
      ],
    },
    { type: "text", content: " and warm the liquid color." },
  ]);
});
