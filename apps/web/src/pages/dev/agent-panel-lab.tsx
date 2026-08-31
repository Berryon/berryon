import { AgentEventCards } from "@/components/canvas/agent-event-cards";
import { MessageBubble } from "@/components/canvas/agent-message-bubble";
import { AgentThinkingIndicator } from "@/components/canvas/agent-thinking-indicator";
import { CanvasTopBar } from "@/components/canvas/canvas-top-bar";
import { ChatPanel } from "@/components/canvas/chat-panel";
import { getVisibleAgentEvents } from "@/components/canvas/chat-panel-visible-events";
import { type ChatMessage, type ChatMessageMode, useAgentStore } from "@/stores/use-agent-store";
import {
  type AgentEvent,
  type AgentMessageSegment,
  agentDisplayEventFixtures,
  agentDisplayMessageFixtures,
} from "@repo/shared";
import { useEffect, useMemo, useState } from "react";

type LabScenario = {
  id: string;
  label: string;
  description: string;
  messages: ChatMessage[];
  events: AgentEvent[];
  showThinking?: boolean;
};

const NOW = Date.parse("2026-06-01T04:00:00.000Z");

function assistantMessage(
  id: string,
  segments: AgentMessageSegment[],
  mode: ChatMessageMode = "agent",
): ChatMessage {
  return {
    id,
    role: "assistant",
    mode,
    segments,
    timestamp: NOW,
  };
}

function userMessage(id: string, content: string, mode: ChatMessageMode = "agent"): ChatMessage {
  return {
    id,
    role: "user",
    mode,
    segments: [{ type: "text", content }],
    timestamp: NOW,
  };
}

const LAB_SCENARIOS: LabScenario[] = [
  {
    id: "resizable-dock",
    label: "Resizable dock",
    description: "Live canvas shell with the real top bar and resizable assistant panel.",
    messages: [],
    events: [],
  },
  {
    id: "empty",
    label: "Empty state",
    description: "Baseline shell before message data exists.",
    messages: [],
    events: [],
  },
  {
    id: "agent-thinking",
    label: "Agent thinking",
    description: "Compact animated Agent mark while the agent is working.",
    messages: [userMessage("user-agent-thinking", "Explore three campaign directions.")],
    events: [],
    showThinking: true,
  },
  {
    id: "normal-chat",
    label: "Normal chat",
    description: "Assistant gives design guidance without tool execution.",
    messages: [
      userMessage("user-normal-chat", "What can you see on the canvas right now?"),
      assistantMessage("assistant-normal-chat", [
        {
          type: "text",
          content:
            "The canvas currently contains three visual directions.\n\n1. **Dark fantasy game poster** — a vertical cinematic composition with a strong title hierarchy.\n2. **Coastal pet photography** — a bright lifestyle image with generous open space.\n3. **Wildlife conservation infographic** — a dense editorial layout combining photography, maps, and supporting facts.",
        },
        {
          type: "brand_kit",
          status: "applied",
          brandKitId: "4fc8aca8-ab95-4f31-a2f3-af049cb7666d",
          brandNameAtGeneration: "MANKEE",
        },
      ]),
    ],
    events: [],
  },
  {
    id: "user-reference-preview",
    label: "User reference preview",
    description: "A sent image reference reveals its larger preview on hover or keyboard focus.",
    messages: [
      {
        id: "user-reference-preview",
        role: "user",
        mode: "agent",
        timestamp: NOW,
        segments: [
          { type: "text", content: "Use this image as the visual reference. " },
          {
            type: "references",
            items: [
              {
                id: "reference-preview-image",
                source: "attached",
                mediaType: "image",
                url: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='320' height='320'%3E%3Crect width='320' height='320' fill='%23c9b29b'/%3E%3Ccircle cx='160' cy='132' r='72' fill='%233a312a'/%3E%3Cpath d='M88 252h144' stroke='%23fff' stroke-width='18'/%3E%3C/svg%3E",
                label: "Packaging reference",
              },
            ],
          },
        ],
      },
    ],
    events: [],
  },
  {
    id: "image-queued",
    label: "Image queued",
    description: "Generation placeholder remains inside the assistant message.",
    messages: [
      userMessage("user-image-queued", "Generate one sunscreen product hero image."),
      assistantMessage("assistant-image-queued", agentDisplayMessageFixtures.imageGenerationQueued),
    ],
    events: [],
  },
  {
    id: "image-running",
    label: "Image running",
    description: "Running generation keeps the live status inside the assistant message.",
    messages: [
      userMessage("user-image-running", "Generate a minimal sunscreen still life."),
      assistantMessage(
        "assistant-image-running",
        agentDisplayMessageFixtures.imageGenerationRunning,
      ),
    ],
    events: [],
  },
  {
    id: "image-succeeded",
    label: "Image succeeded",
    description: "Generated media result is message-owned, not an event card.",
    messages: [
      userMessage("user-image-succeeded", "Make the bottle communicate SPF more clearly."),
      assistantMessage(
        "assistant-image-succeeded",
        agentDisplayMessageFixtures.imageGenerationSucceeded,
      ),
    ],
    events: [agentDisplayEventFixtures.generationToolStatus, agentDisplayEventFixtures.mediaResult],
  },
  {
    id: "mixed-mode-ownership",
    label: "Mixed mode ownership",
    description: "A completed Agent canvas inspection must not trail the newer direct image turn.",
    messages: [
      userMessage("user-inspect-canvas", "What is currently on the canvas?"),
      assistantMessage("assistant-inspect-canvas", [
        { type: "text", content: "The canvas currently contains three campaign images." },
      ]),
      userMessage("user-direct-image", "Generate a skincare ecommerce hero image.", "image"),
      assistantMessage(
        "assistant-direct-image",
        agentDisplayMessageFixtures.imageGenerationSucceeded,
        "image",
      ),
      userMessage("user-direct-video", "Animate the product into a short video.", "video"),
      assistantMessage(
        "assistant-direct-video",
        agentDisplayMessageFixtures.videoGenerationSucceeded,
        "video",
      ),
    ],
    events: [
      {
        id: "event-read-canvas-success",
        runId: "run-inspect-canvas",
        createdAt: "2026-08-31T10:00:00.000Z",
        type: "tool_status",
        payload: {
          toolCallId: "tool-read-canvas",
          toolName: "read_canvas",
          labelKey: "canvas.agent.tools.readCanvas",
          status: "success",
        },
      },
    ],
  },
  {
    id: "image-batch-succeeded",
    label: "Image batch succeeded",
    description: "Multiple generated outputs stay grouped in one assistant task card.",
    messages: [
      userMessage("user-image-batch", "Generate three cohesive campaign directions."),
      assistantMessage(
        "assistant-image-batch",
        agentDisplayMessageFixtures.imageGenerationBatchSucceeded,
      ),
    ],
    events: [],
  },
  {
    id: "generation-failed",
    label: "Generation failed",
    description: "Failure copy is rendered in the message-owned task card.",
    messages: [
      userMessage("user-generation-failed", "Try one more product render."),
      assistantMessage("assistant-generation-failed", agentDisplayMessageFixtures.generationFailed),
    ],
    events: [],
  },
  {
    id: "agent-error",
    label: "Agent error",
    description: "Runtime failure stays attached to the turn and exposes a retry action.",
    messages: [
      userMessage("user-agent-error", "Keep the bottle and warm the liquid color."),
      assistantMessage("assistant-agent-error", [
        {
          type: "error",
          message: "This turn did not finish. Please retry.",
          code: "AGENT_PROTOCOL_VIOLATION",
          retryable: true,
        },
      ]),
    ],
    events: [],
  },
  {
    id: "submit-error",
    label: "Submit error",
    description: "Generation submission errors remain attached to the assistant message.",
    messages: [
      userMessage("user-submit-error", "Generate another product render."),
      assistantMessage(
        "assistant-submit-error",
        agentDisplayMessageFixtures.generationSubmissionError,
      ),
    ],
    events: [],
  },
  {
    id: "grouped-canvas-events",
    label: "Grouped canvas events",
    description: "Repeated action events collapse in the display adapter.",
    messages: [userMessage("user-grouped-events", "Arrange all product images into a tidy grid.")],
    events: [
      agentDisplayEventFixtures.rawToolCall,
      ...agentDisplayEventFixtures.repeatedCanvasActions,
    ],
  },
];

function ResizableDockLab() {
  const openPanel = useAgentStore((s) => s.openPanel);
  const closePanel = useAgentStore((s) => s.closePanel);

  useEffect(() => {
    openPanel();

    return () => {
      closePanel();
    };
  }, [closePanel, openPanel]);

  return (
    <div className="fixed inset-0 overflow-hidden bg-background text-foreground">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,hsl(var(--foreground)/0.09)_1px,transparent_1px)] [background-size:56px_56px]" />
      <div className="absolute left-8 top-24 max-w-sm rounded-[14px] border border-border/70 bg-popover/70 p-4 text-sm shadow-[0_18px_48px_hsl(var(--background)/0.28)] backdrop-blur-md">
        <p className="font-medium text-foreground">Resizable dock lab</p>
        <p className="mt-1 text-muted-foreground">
          Drag the assistant panel left edge. The publish and credits controls should stay 24px away
          from the panel.
        </p>
      </div>
      <CanvasTopBar
        projectId="agent-panel-lab"
        projectName="Agent Panel Lab Canvas"
        isSaving={false}
        saveStatus="saved"
        brandBindingStatus="unbound"
      />
      <ChatPanel />
    </div>
  );
}

export function AgentPanelLabPage() {
  const [activeId, setActiveId] = useState(() => {
    if (typeof window === "undefined") {
      return LAB_SCENARIOS[0].id;
    }

    const requestedScenarioId = new URLSearchParams(window.location.search).get("scenario");

    if (
      requestedScenarioId &&
      LAB_SCENARIOS.some((scenario) => scenario.id === requestedScenarioId)
    ) {
      return requestedScenarioId;
    }

    return LAB_SCENARIOS[0].id;
  });
  const activeScenario =
    LAB_SCENARIOS.find((scenario) => scenario.id === activeId) ?? LAB_SCENARIOS[0];
  const isResizableDock = activeScenario.id === "resizable-dock";
  const visibleEvents = useMemo(
    () => getVisibleAgentEvents(activeScenario.events, activeScenario.messages.length > 0),
    [activeScenario],
  );

  if (isResizableDock) {
    return <ResizableDockLab />;
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto flex min-h-screen max-w-6xl gap-6 px-6 py-6">
        <aside className="w-64 shrink-0 border-border/70 border-r pr-4">
          <p className="mb-3 text-muted-foreground text-xs uppercase tracking-[0.18em]">
            Agent Panel Lab
          </p>
          <div className="space-y-1.5">
            {LAB_SCENARIOS.map((scenario) => (
              <button
                key={scenario.id}
                type="button"
                onClick={() => setActiveId(scenario.id)}
                className={`w-full rounded-[10px] px-3 py-2 text-left text-sm transition-colors ${
                  scenario.id === activeId
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted/[0.36] text-muted-foreground hover:bg-muted/[0.58] hover:text-foreground"
                }`}
              >
                {scenario.label}
              </button>
            ))}
          </div>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col">
          <header className="mb-5">
            <h1 className="font-semibold text-2xl">{activeScenario.label}</h1>
            <p className="mt-1 text-muted-foreground text-sm">{activeScenario.description}</p>
          </header>

          <div className="max-w-[460px] flex-1 overflow-hidden rounded-[18px] border border-border/80 bg-card shadow-[0_18px_48px_hsl(var(--background)/0.28)]">
            <div className="border-border/70 border-b px-4 py-3">
              <p className="font-medium text-sm">Berryon Agent</p>
            </div>
            <div className="max-h-[760px] min-h-[560px] space-y-3 overflow-y-auto px-4 py-4">
              {activeScenario.messages.length === 0 &&
              visibleEvents.length === 0 &&
              !activeScenario.showThinking ? (
                <div className="flex min-h-[480px] items-center justify-center text-center text-muted-foreground text-sm">
                  No messages or runtime events.
                </div>
              ) : null}

              {activeScenario.messages.map((message) => (
                <MessageBubble key={message.id} message={message} onRetry={() => undefined} />
              ))}

              {visibleEvents.length > 0 ? <AgentEventCards events={visibleEvents} /> : null}
              {activeScenario.showThinking ? <AgentThinkingIndicator /> : null}
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

export default AgentPanelLabPage;
