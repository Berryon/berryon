import { z } from "zod";
import { activeVideoModelSchema } from "../config/video-model-catalog";
import { flowProposalSchema } from "../lib/flow-runs";
import { agentContextSchema } from "./agent-context";
import { agentComposerPinsSegmentSchema, agentMessagePinsSegmentSchema } from "./agent-pins";
import { agentQuestionReceiptSchema, agentQuestionSchema } from "./agent-question";
import { agentSkillMetadataSchema } from "./agent-skills";
import { aiModelSchema } from "./ai-image";
import {
  generationTaskReservationStatusSchema,
  generationTaskResultSchema,
  generationTaskStatusSchema,
} from "./generation-task";
import { mediaReferenceSchema } from "./media-reference";
import {
  editFilmActionSchema,
  editFlowActionSchema,
  flowAgentEditResultSchema,
  flowAgentRunReportSchema,
  requestFilmAudioActionSchema,
  requestFlowMediaActionSchema,
  requestFlowRunActionSchema,
} from "./node-flow-agent";

export const AGENT_RUN_STATUSES = [
  "running",
  "awaiting_input",
  "completed",
  "failed",
  "cancelled",
  "limit_reached",
  "blocked",
] as const;

export const agentRunStatusSchema = z.enum(AGENT_RUN_STATUSES);

// A paid tool call that the prepaid USD balance cannot cover stops the run. The amounts come
// from the submission error and are absent when the failure did not carry them.
export const agentInsufficientBalanceSchema = z.object({
  code: z.literal("INSUFFICIENT_BALANCE"),
  requiredMicroUsd: z.number().int().nonnegative().optional(),
  balanceMicroUsd: z.number().int().nonnegative().optional(),
});

// Run completion is separate from tool success and asynchronous media delivery.
export const agentRunStateSchema = z.object({
  runId: z.guid(),
  status: agentRunStatusSchema,
  reason: agentInsufficientBalanceSchema.optional(),
});
export const agentRunDoneSchema = agentRunStateSchema.refine(
  (run) =>
    run.status !== "running" &&
    run.status !== "awaiting_input" &&
    (run.status !== "blocked" || !!run.reason),
  { message: "A terminal run result is required; blocked runs must include a reason" },
);
export type AgentRunState = z.infer<typeof agentRunStateSchema>;
export type AgentInsufficientBalance = z.infer<typeof agentInsufficientBalanceSchema>;

// --- Individual action schemas (LLM-outputtable) ---

const canvasActionCorrelationSchema = {
  runId: z.guid().optional(),
  projectId: z.guid().optional(),
  toolCallId: z.string().min(1).optional(),
};

export const committedConstraintsSchema = z
  .object({
    preserve: z.array(z.string().trim().min(1).max(120)).max(12),
    avoid: z.array(z.string().trim().min(1).max(120)).max(12),
  })
  .refine((constraints) => constraints.preserve.length > 0 || constraints.avoid.length > 0, {
    message: "Provide at least one committed constraint.",
  });

export const messageActionSchema = z.object({
  _type: z.literal("message"),
  text: z.string(),
});

export const moveShapeActionSchema = z.object({
  _type: z.literal("move_shape"),
  ...canvasActionCorrelationSchema,
  shapeId: z.string(),
  x: z.number(),
  y: z.number(),
});

export const deleteShapeActionSchema = z.object({
  _type: z.literal("delete_shape"),
  ...canvasActionCorrelationSchema,
  shapeId: z.string(),
});

export const selectShapeActionSchema = z.object({
  _type: z.literal("select_shape"),
  ...canvasActionCorrelationSchema,
  shapeIds: z.array(z.string()),
});

export const generateImageActionSchema = z.object({
  _type: z.literal("generate_image"),
  prompt: z.string(),
  aspectRatio: z.enum(["1:1", "3:4", "4:3", "9:16", "16:9"]).optional(),
  numberOfImages: z.number().int().min(1).max(4).optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const createCharacterActionSchema = z.object({
  _type: z.literal("create_character"),
  name: z.string(),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
  imagePrompt: z.string(),
  aspectRatio: z.enum(["1:1", "3:4", "4:3", "9:16", "16:9"]).optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const arrangeShapesActionSchema = z.object({
  _type: z.literal("arrange_shapes"),
  ...canvasActionCorrelationSchema,
  layout: z.enum(["grid", "row", "column", "free"]),
  fitContent: z.boolean().optional(),
  positions: z.array(
    z
      .object({
        shapeId: z.string(),
        x: z.number(),
        y: z.number(),
        w: z.number().positive().optional(),
        h: z.number().positive().optional(),
      })
      .refine((position) => (position.w === undefined) === (position.h === undefined), {
        message: "Provide both w and h when resizing a shape.",
      }),
  ),
  gap: z.number().optional(),
});

export const generateVideoActionSchema = z.object({
  _type: z.literal("generate_video"),
  prompt: z.string(),
  aspectRatio: z.enum(["16:9", "9:16"]).optional(),
  duration: z.number().int().min(4).max(8).optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const createScriptActionSchema = z.object({
  _type: z.literal("create_script"),
  ...canvasActionCorrelationSchema,
  shapeId: z.string().optional(),
  title: z.string().optional(),
  content: z.string(),
  primaryArtifact: z.string().min(1).max(160).optional(),
  committedIdentity: z.string().min(1).max(120).optional(),
  committedConstraints: committedConstraintsSchema.optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const updateScriptActionSchema = z.object({
  _type: z.literal("update_script"),
  ...canvasActionCorrelationSchema,
  shapeId: z.string(),
  title: z.string().optional(),
  content: z.string().optional(),
  mode: z.enum(["replace", "append"]).optional(),
  committedIdentity: z.string().min(1).max(120).optional(),
  committedConstraints: committedConstraintsSchema.optional(),
});

// --- Server-to-client SSE action schemas ---

export const generateImageStartActionSchema = z.object({
  _type: z.literal("generate_image_start"),
  placeholderId: z.string(),
  prompt: z.string(),
  aspectRatio: z.string().optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
  name: z.string().optional(),
});

export const generateImageResultActionSchema = z.object({
  _type: z.literal("generate_image_result"),
  placeholderId: z.string(),
  imageUrl: z.string(),
  imageId: z.string().optional(),
  width: z.number(),
  height: z.number(),
  name: z.string().optional(),
});

export const generateImageErrorActionSchema = z.object({
  _type: z.literal("generate_image_error"),
  placeholderId: z.string(),
  error: z.string(),
  name: z.string().optional(),
});

export const generateVideoStartActionSchema = z.object({
  _type: z.literal("generate_video_start"),
  placeholderId: z.string(),
  prompt: z.string(),
  aspectRatio: z.string().optional(),
  duration: z.number().optional(),
  position: z.object({ x: z.number(), y: z.number() }).optional(),
});

export const generateVideoResultActionSchema = z.object({
  _type: z.literal("generate_video_result"),
  placeholderId: z.string(),
  videoUrl: z.string(),
  videoId: z.string().optional(),
  width: z.number(),
  height: z.number(),
});

export const generateVideoErrorActionSchema = z.object({
  _type: z.literal("generate_video_error"),
  placeholderId: z.string(),
  error: z.string(),
});

export const generationTaskSubmittedActionSchema = z.object({
  _type: z.literal("generation_task_submitted"),
  taskId: z.string(),
  projectId: z.string(),
  mediaType: z.enum(["image", "video"]),
  operation: z.literal("decompose").optional(),
  sourceShapeId: z.string().min(1).max(500).optional(),
  status: generationTaskStatusSchema.optional(),
  prompt: z.string(),
  aspectRatio: z.string(),
  outputCount: z.number().int().min(1).max(4).optional(),
  name: z.string().optional(),
  artifactIntent: z.string().min(1).max(160).optional(),
  supersedesShapeIds: z.array(z.string()).max(6).optional(),
});

// --- Full action union (includes server-to-client events, for frontend types) ---

export const agentActionSchema = z.discriminatedUnion("_type", [
  messageActionSchema,
  createCharacterActionSchema,
  moveShapeActionSchema,
  deleteShapeActionSchema,
  selectShapeActionSchema,
  generateImageActionSchema,
  arrangeShapesActionSchema,
  generateVideoActionSchema,
  generateImageStartActionSchema,
  generateImageResultActionSchema,
  generateImageErrorActionSchema,
  generateVideoStartActionSchema,
  generateVideoResultActionSchema,
  generateVideoErrorActionSchema,
  generationTaskSubmittedActionSchema,
  createScriptActionSchema,
  updateScriptActionSchema,
  editFilmActionSchema,
  editFlowActionSchema,
  requestFilmAudioActionSchema,
  requestFlowRunActionSchema,
  requestFlowMediaActionSchema,
]);

// --- Action status schema (SSE action_status events) ---

export const agentWebSearchModeSchema = z.enum(["text", "text_to_image", "image_to_image"]);
export type AgentWebSearchMode = z.infer<typeof agentWebSearchModeSchema>;

export const agentWebSearchSourceSchema = z.object({
  title: z.string().min(1).max(200),
  url: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .refine((value) => {
      try {
        const url = new URL(value);
        return !url.username && !url.password;
      } catch {
        return false;
      }
    }),
  siteName: z.string().min(1).max(120).optional(),
  imageAlt: z.string().min(1).max(240).optional(),
});

export const inspirationImageUrlSchema = z
  .string()
  .max(4096)
  .regex(/^https:\/\/search-image\.deepseeksvc\.com\/image\/[a-zA-Z0-9_][a-zA-Z0-9_.~-]*$/);
export const inspirationPreviewsSchema = z
  .array(
    z.object({
      id: z.uuid(),
      url: inspirationImageUrlSchema,
    }),
  )
  .max(4);

const visualNote = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^<>\r\n]+$/);
export const inspirationNotesSchema = z.object({
  label: visualNote.max(48),
  light: visualNote,
  composition: visualNote,
  palette: visualNote,
  material: visualNote,
});
export type InspirationNotes = z.infer<typeof inspirationNotesSchema>;
export const inspirationCardSchema = z.object({
  id: z.uuid(),
  sourceIndex: z.number().int().min(0).max(4),
  notes: inspirationNotesSchema,
});
export type InspirationCard = z.infer<typeof inspirationCardSchema>;

export const actionStatusSchema = z.object({
  type: z.string(),
  label: z.string(),
  toolCallId: z.string().optional(),
  labelKey: z.string().optional(),
  durationMs: z.number().nonnegative().optional(),
  status: z.enum(["pending", "dispatched", "success", "error"]),
  error: z.string().optional(),
  errorCode: z.string().optional(),
  errorDetails: z.record(z.string(), z.unknown()).optional(),
  attempt: z.number().optional(),
  taskId: z.string().optional(),
  webSearch: z
    .object({
      mode: agentWebSearchModeSchema.optional(),
      cardLanguage: z.enum(["en", "zh"]).optional(),
      referenceLocale: z
        .string()
        .regex(/^[a-z]{2,3}$/)
        .optional(),
      cards: z.array(inspirationCardSchema).max(4).optional(),
      sources: z.array(agentWebSearchSourceSchema).max(5),
      retrievedAt: z.iso.datetime(),
    })
    .optional(),
  webFetch: z
    .object({
      source: agentWebSearchSourceSchema,
      retrievedAt: z.iso.datetime(),
    })
    .optional(),
});

// --- Persisted chat message segment schemas ---

const conversationLanguage = z
  .object({
    tag: z.string().regex(/^(?:[a-z]{2,3}|und-Latn)$/),
    explicit: z.boolean(),
  })
  .optional();

export const agentInspirationIntentSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("similar"), cardId: z.uuid() }),
  z.object({
    kind: z.literal("plan"),
    selections: z
      .array(
        z.object({
          cardId: z.uuid(),
          role: z.enum(["light", "composition", "palette", "material"]),
        }),
      )
      .min(1)
      .max(4),
  }),
]);
export type AgentInspirationIntent = z.infer<typeof agentInspirationIntentSchema>;

export const agentMessageTextSegmentSchema = z.object({
  inspiration: agentInspirationIntentSchema.optional(),
  conversationLanguage,
  type: z.literal("text"),
  content: z.string(),
});

export const agentMessageActionSegmentSchema = z.object({
  type: z.literal("action"),
  action: actionStatusSchema,
});

export const agentMessageReferenceItemSchema = z.object({
  id: z.string(),
  source: z.enum(["attached", "selected_shape"]),
  mediaType: z.enum(["image", "video"]).optional(),
  url: mediaReferenceSchema.optional(),
  label: z.string().optional(),
  shapeId: z.string().optional(),
});

export const agentMessageReferencesSegmentSchema = z.object({
  conversationLanguage,
  type: z.literal("references"),
  items: z.array(agentMessageReferenceItemSchema).min(1).max(16),
});

export const agentMessageGenerationTaskSegmentSchema = z.object({
  type: z.literal("generation_task"),
  taskId: z.string(),
  mediaType: z.enum(["image", "video"]),
  operation: z.literal("decompose").optional(),
  sourceShapeId: z.string().min(1).max(500).optional(),
  status: generationTaskStatusSchema,
  prompt: z.string().optional(),
  aspectRatio: z.string().optional(),
  name: z.string().optional(),
  results: z.array(generationTaskResultSchema).optional(),
  error: z.string().optional(),
  errorCode: z.string().optional(),
});

export const agentMessageBrandKitSegmentSchema = z.object({
  type: z.literal("brand_kit"),
  status: z.literal("applied"),
  brandKitId: z.guid(),
  brandNameAtGeneration: z.string().trim().min(1),
});

export const agentMessageErrorSegmentSchema = z.object({
  type: z.literal("error"),
  message: z.string(),
  code: z.string().optional(),
  retryable: z.boolean().optional(),
});

export const MAX_AGENT_COMPOSER_REFERENCES = 14;

export const agentComposerReferenceItemSchema = z.object({
  id: z.string().trim().min(1).max(200),
  url: mediaReferenceSchema,
  label: z.string().trim().min(1).max(120),
});

export const agentComposerTextSegmentSchema = z.object({
  inspiration: agentInspirationIntentSchema.optional(),
  type: z.literal("text"),
  content: z.string().max(10_000),
});

export const agentComposerReferencesSegmentSchema = z.object({
  type: z.literal("references"),
  items: z.array(agentComposerReferenceItemSchema).min(1).max(MAX_AGENT_COMPOSER_REFERENCES),
});

export const agentComposerSkillSegmentSchema = z.object({
  type: z.literal("skill"),
  skillId: z.string().min(1).max(64),
});

export const agentMessageSkillSegmentSchema = z.object({
  conversationLanguage,
  type: z.literal("skill"),
  skill: agentSkillMetadataSchema,
  source: z.enum(["user_selected", "inherited"]).optional(),
});

export const agentComposerSegmentSchema = z.discriminatedUnion("type", [
  agentComposerTextSegmentSchema,
  agentComposerReferencesSegmentSchema,
  agentComposerSkillSegmentSchema,
  agentComposerPinsSegmentSchema,
]);

export const agentComposerContentSchema = z
  .array(agentComposerSegmentSchema)
  .min(1)
  .max(64)
  .superRefine((segments, context) => {
    if (segments.filter((segment) => segment.type === "skill").length > 1) {
      context.addIssue({ code: "custom", message: "Choose one effect Skill per message" });
    }
    if (segments.filter((segment) => segment.type === "pins").length > 1) {
      context.addIssue({ code: "custom", message: "Send all image pins in one ordered list" });
    }
    const referenceCount = segments.reduce(
      (count, segment) => count + (segment.type === "references" ? segment.items.length : 0),
      0,
    );
    if (referenceCount <= MAX_AGENT_COMPOSER_REFERENCES) return;
    context.addIssue({
      code: z.ZodIssueCode.custom,
      message: `Composer content supports at most ${MAX_AGENT_COMPOSER_REFERENCES} references`,
    });
  });

export const agentMessageSegmentSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("question"), question: agentQuestionSchema }),
  agentMessageTextSegmentSchema,
  agentMessageActionSegmentSchema,
  agentMessageReferencesSegmentSchema,
  agentMessageGenerationTaskSegmentSchema,
  agentMessageBrandKitSegmentSchema,
  agentMessageErrorSegmentSchema,
  agentMessageSkillSegmentSchema,
  agentMessagePinsSegmentSchema.extend({ conversationLanguage }),
  flowAgentRunReportSchema,
]);

// --- Agent Runtime v2 event schemas ---

const agentEventBaseSchema = z.object({
  id: z.string(),
  runId: z.string(),
  createdAt: z.string(),
});

export const agentTextSegmentEventSchema = agentEventBaseSchema.extend({
  type: z.literal("text_segment"),
  payload: z.object({
    text: z.string(),
    segmentId: z.string().optional(),
    role: z.enum(["user", "assistant", "system"]).optional(),
  }),
});

export const agentToolCallEventSchema = agentEventBaseSchema.extend({
  type: z.literal("tool_call"),
  payload: z.object({
    toolCallId: z.string(),
    toolName: z.string(),
    labelKey: z.string().optional(),
    input: z.unknown().optional(),
    mutatesCanvas: z.boolean().optional(),
    costsCredits: z.boolean().optional(),
    taskId: z.string().optional(),
  }),
});

export const agentToolStatusEventSchema = agentEventBaseSchema.extend({
  type: z.literal("tool_status"),
  payload: z.object({
    toolName: z.string(),
    status: z.enum(["pending", "dispatched", "success", "error", "retry"]),
    toolCallId: z.string().optional(),
    labelKey: z.string().optional(),
    error: z.string().optional(),
    errorCode: z.string().optional(),
    errorDetails: z.record(z.string(), z.unknown()).optional(),
    resultSummary: z.record(z.string(), z.unknown()).optional(),
    attempt: z.number().int().positive().optional(),
    taskId: z.string().optional(),
    taskStatus: generationTaskStatusSchema.optional(),
    reservedMicroUsd: z.number().int().nonnegative().optional(),
    reservationStatus: generationTaskReservationStatusSchema.optional(),
    mutatesCanvas: z.boolean().optional(),
    costsCredits: z.boolean().optional(),
    canvasContext: agentContextSchema.optional(),
    flowResult: flowAgentEditResultSchema.optional(),
  }),
});

export const agentMediaResultEventSchema = agentEventBaseSchema.extend({
  type: z.literal("media_result"),
  payload: z.object({
    mediaType: z.enum(["image", "video"]),
    // Display events also power local static UI fixtures; submitted references are strict above.
    url: z.string().min(1),
    taskId: z.string().optional(),
    mediaId: z.string().optional(),
    prompt: z.string().optional(),
    model: z.string().optional(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
    name: z.string().optional(),
  }),
});

export const agentCanvasChangeEventSchema = agentEventBaseSchema.extend({
  type: z.literal("canvas_change"),
  payload: z.object({
    action: z.enum(["create", "update", "delete", "move", "select", "arrange"]),
    shapeIds: z.array(z.string()),
    toolCallId: z.string().optional(),
    taskId: z.string().optional(),
    summary: z.string().optional(),
  }),
});

export const MAX_AGENT_GENERATION_MODEL_PREFERENCES = 16;

export const agentGenerationOverridesSchema = z.object({
  imageModelId: z.string().optional(),
  videoModelId: activeVideoModelSchema.optional(),
  imageModelIds: z.array(aiModelSchema).max(MAX_AGENT_GENERATION_MODEL_PREFERENCES).optional(),
  videoModelIds: z
    .array(activeVideoModelSchema)
    .max(MAX_AGENT_GENERATION_MODEL_PREFERENCES)
    .optional(),
});

export const agentErrorEventSchema = agentEventBaseSchema.extend({
  type: z.literal("error"),
  payload: z.object({
    message: z.string(),
    code: z.string().optional(),
    retryable: z.boolean().optional(),
    toolCallId: z.string().optional(),
  }),
});

export const agentSuggestionEventSchema = agentEventBaseSchema.extend({
  type: z.literal("suggestion"),
  payload: z.object({
    text: z.string(),
    action: z.string().optional(),
  }),
});

export const MAX_AGENT_PENDING_STEERS = 3;
export const MAX_AGENT_RUN_STEERS = 20;

export const agentSteerRequestSchema = z.object({
  projectId: z.guid(),
  runId: z.guid(),
  clientSubmissionId: z.guid(),
  content: agentComposerContentSchema,
  canvasContext: agentContextSchema,
  generationOverrides: agentGenerationOverridesSchema.optional(),
  moodboardId: z.guid().optional(),
  selectedSkillVersion: z.string().min(1).max(128).optional(),
});
export const agentSteerListRequestSchema = z.object({ projectId: z.guid(), runId: z.guid() });
export const agentSteerInputSchema = z.object({
  id: z.guid(),
  runId: z.guid(),
  clientSubmissionId: z.guid(),
  status: z.enum(["accepted", "applied"]),
  content: z.array(agentComposerSegmentSchema),
  userMessageId: z.guid().nullable(),
  createdAt: z.string(),
  appliedAt: z.string().nullable(),
});
export const agentSteerResponseSchema = z.object({
  input: agentSteerInputSchema,
  duplicate: z.boolean(),
});
export const agentSteerListResponseSchema = z.object({
  runId: z.guid(),
  status: agentRunStatusSchema,
  acceptsSteering: z.boolean(),
  inputs: z.array(agentSteerInputSchema).max(MAX_AGENT_RUN_STEERS),
});
export const agentSteeringAppliedSchema = z.object({
  inputId: z.guid(),
  clientSubmissionId: z.guid(),
  userMessageId: z.guid(),
  stepIndex: z.number().int().nonnegative(),
  content: z.array(agentMessageSegmentSchema),
  createdAt: z.string(),
});
export const agentSteeringAppliedEventSchema = agentEventBaseSchema.extend({
  type: z.literal("steering_applied"),
  payload: agentSteeringAppliedSchema,
});
export type AgentSteerRequest = z.infer<typeof agentSteerRequestSchema>;
export type AgentSteerInput = z.infer<typeof agentSteerInputSchema>;
export type AgentSteerResponse = z.infer<typeof agentSteerResponseSchema>;
export type AgentSteerListResponse = z.infer<typeof agentSteerListResponseSchema>;
export type AgentSteeringApplied = z.infer<typeof agentSteeringAppliedSchema>;

export const agentEventSchema = z.discriminatedUnion("type", [
  agentEventBaseSchema.extend({
    type: z.literal("flow_proposal"),
    payload: flowProposalSchema,
  }),
  agentEventBaseSchema.extend({ type: z.literal("question"), payload: agentQuestionReceiptSchema }),
  agentTextSegmentEventSchema,
  agentToolCallEventSchema,
  agentToolStatusEventSchema,
  agentMediaResultEventSchema,
  agentCanvasChangeEventSchema,
  agentErrorEventSchema,
  agentSuggestionEventSchema,
  agentSteeringAppliedEventSchema,
]);

// --- Derived types ---

export type MessageAction = z.infer<typeof messageActionSchema>;
export type CreateCharacterAction = z.infer<typeof createCharacterActionSchema>;
export type MoveShapeAction = z.infer<typeof moveShapeActionSchema>;
export type DeleteShapeAction = z.infer<typeof deleteShapeActionSchema>;
export type SelectShapeAction = z.infer<typeof selectShapeActionSchema>;
export type GenerateImageAction = z.infer<typeof generateImageActionSchema>;
export type ArrangeShapesAction = z.infer<typeof arrangeShapesActionSchema>;
export type GenerateImageStartAction = z.infer<typeof generateImageStartActionSchema>;
export type GenerateImageResultAction = z.infer<typeof generateImageResultActionSchema>;
export type GenerateImageErrorAction = z.infer<typeof generateImageErrorActionSchema>;
export type GenerateVideoAction = z.infer<typeof generateVideoActionSchema>;
export type GenerateVideoStartAction = z.infer<typeof generateVideoStartActionSchema>;
export type GenerateVideoResultAction = z.infer<typeof generateVideoResultActionSchema>;
export type GenerateVideoErrorAction = z.infer<typeof generateVideoErrorActionSchema>;
export type CreateScriptAction = z.infer<typeof createScriptActionSchema>;
export type UpdateScriptAction = z.infer<typeof updateScriptActionSchema>;
export type GenerationTaskSubmittedAction = z.infer<typeof generationTaskSubmittedActionSchema>;
export type AgentAction = z.infer<typeof agentActionSchema>;
export type ActionStatus = z.infer<typeof actionStatusSchema>;
export type AgentMessageTextSegment = z.infer<typeof agentMessageTextSegmentSchema>;
export type AgentMessageActionSegment = z.infer<typeof agentMessageActionSegmentSchema>;
export type AgentMessageGenerationTaskSegment = z.infer<
  typeof agentMessageGenerationTaskSegmentSchema
>;
export type AgentMessageBrandKitSegment = z.infer<typeof agentMessageBrandKitSegmentSchema>;
export type AgentMessageErrorSegment = z.infer<typeof agentMessageErrorSegmentSchema>;
export type AgentMessageSegment = z.infer<typeof agentMessageSegmentSchema>;
export type AgentComposerReferenceItem = z.infer<typeof agentComposerReferenceItemSchema>;
export type AgentComposerSegment = z.infer<typeof agentComposerSegmentSchema>;
export type AgentGenerationOverrides = z.infer<typeof agentGenerationOverridesSchema>;
export type AgentTextSegmentEvent = z.infer<typeof agentTextSegmentEventSchema>;
export type AgentToolCallEvent = z.infer<typeof agentToolCallEventSchema>;
export type AgentToolStatusEvent = z.infer<typeof agentToolStatusEventSchema>;
export type AgentMediaResultEvent = z.infer<typeof agentMediaResultEventSchema>;
export type AgentCanvasChangeEvent = z.infer<typeof agentCanvasChangeEventSchema>;
export type AgentErrorEvent = z.infer<typeof agentErrorEventSchema>;
export type AgentSuggestionEvent = z.infer<typeof agentSuggestionEventSchema>;
export type AgentEvent = z.infer<typeof agentEventSchema>;
export type AgentRunStatus = z.infer<typeof agentRunStatusSchema>;
export type AgentRunTerminalStatus = Exclude<AgentRunStatus, "running" | "awaiting_input">;
