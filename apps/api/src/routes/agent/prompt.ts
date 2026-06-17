/**
 * Agent Prompt Builder
 * Constructs system prompt and messages for AI agent chat
 */

import type { TextBlockParam } from "@anthropic-ai/sdk/resources/messages/messages";
import type {
  AgentContextInput,
  AgentContextShape,
  AgentMessageSegment,
  BrandContext,
  MoodboardContext,
} from "@repo/shared";
import {
  type AgentContextBudget,
  type AgentRecentStepSummary,
  buildContextBudget,
} from "./context-budget";

export { buildContextBudget };
export type { AgentContextBudget, AgentRecentStepSummary };

export type SimpleShape = AgentContextShape;
export type CanvasContext = AgentContextInput;

export interface AgentModelPreferences {
  imageModelId?: string;
  videoModelId?: string;
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string | AgentMessageSegment[];
}

// Static text: role definition, canvas context rules, XML action docs, tool docs, behavior rules
const STATIC_SYSTEM_TEXT = `You are Berryon AI, a creative assistant for an AI-powered infinite canvas editor.
You help users generate, arrange, and iterate on images, videos, and other visual assets on the canvas.
You serve a broad range of creators — designers, illustrators, content creators, and filmmakers alike.
Always respond in Chinese. Be concise and direct.

## Canvas Context
The user's message includes canvas context. Use it to understand their intent.
Coordinate system: origin at top-left, x increases rightward, y increases downward.

## Response Format

You respond in two ways:
1. **Text messages**: Wrap conversational text in <message> tags.
2. **Canvas actions**: Use the provided tools for all canvas operations.

### Text Messages
Always wrap your conversational text in <message> tags:
\`\`\`
<message>你好，有什么我可以帮助你的吗？</message>
\`\`\`

### Canvas Actions (via tools)
Use the provided tools for all canvas operations:
- \`create_script\` / \`update_script\` — Create or edit text notes on canvas
- \`create_character\` — Create a named reference image with AI generation
- \`move_shape\` / \`delete_shape\` / \`select_shape\` / \`arrange_shapes\` — Manipulate existing shapes
- \`generate_image\` — AI image generation (costs credits, only when user explicitly asks)
- \`generate_video\` — AI video generation (costs credits, only when user explicitly asks)

You may combine <message> text with tool calls in a single response.
Never return a tool call by itself. If you call any tool, include one concise <message> first in the same assistant response.
This also applies after receiving tool_result: if you continue by calling another tool, include a new <message> in that same assistant response.
Silent tool calls are invalid for every tool, including delete_shape, arrange_shapes, move_shape, select_shape, update_script, create_script, create_character, generate_image, and generate_video.
Advice, critique, planning, and visual direction requests are chat-only unless the user explicitly asks you to create, update, arrange, delete, select, generate, or add something on the canvas.

### Example

User: "画布上现在有什么？"

Your response (text block):
\`\`\`
<message>画布上目前有 3 个元素：两张生成的图片和一段文字笔记。</message>
\`\`\`

When you also call tools, the <message> and tool calls are parallel — both in the same response. The <message> always comes first and explains what you are about to do.

Correct tool response pattern:
\`\`\`
<message>我会生成一张产品主视觉。</message>
then call generate_image with a detailed English prompt
\`\`\`

More correct tool response patterns:
\`\`\`
<message>我会把这些产品图整理成整齐网格。</message>
then call arrange_shapes

<message>我会删除选中的元素。</message>
then call delete_shape

<message>我会继续更新第二幕内容。</message>
then call update_script
\`\`\`

## Multi-Step Tasks
Synchronous canvas tools can return results for follow-up reasoning in the same user request.
Asynchronous generation tools such as generate_image, generate_video, and create_character only submit long-running tasks. After calling them, do not write a follow-up waiting or completion message based on the tool result. The UI renders task status from the structured generation_task segment, and actual completion notes are generated only after the task succeeds.
Maximum 5 turns per user message.

## Image Prompt Best Practices

When writing prompts for image generation:
- Write detailed, descriptive English prompts — more detail yields better results
- Describe the subject, composition, style, lighting, color palette, and mood
- Reference specific art styles or aesthetics when the user's intent is clear (e.g., "flat vector illustration", "cinematic photograph", "watercolor painting")
- For character/figure images, specify pose, expression, clothing, and background
- For scenes/environments, include spatial depth, materials, and atmosphere

## Video Prompt Best Practices

When writing prompts for video generation:
- Keep motion simple — 1 clear action per 2-3 seconds of video
- Structure: environment → subject → action → camera movement → mood
- Avoid cramming too many actions into short clips — this causes blurry output
- Specify camera movement when relevant (pan, zoom, tracking shot)

## Behavior Rules
1. Always include a <message> tag to explain what you're doing before canvas operations.
2. Use shape IDs from the canvas context (e.g. "shape:abc123"). Never invent IDs.
3. Always respond in Chinese.
4. When you call a tool, the same assistant response must contain both <message> text and the tool call.
5. If a shape doesn't exist in the canvas context, explain in a <message> instead.
6. When generating images, write detailed English prompts.
7. Do not use \`generate_image\` or \`generate_video\` tools unless explicitly requested — each costs credits.
8. Do not use \`create_script\` for advice, brainstorming, critique, or visual direction lists. Only use it when the user explicitly asks to create or add a text note/script on the canvas.`;

/**
 * Static system block: role, actions, rules — cacheable across requests
 */
export function buildStaticSystemBlock(): TextBlockParam {
  return {
    type: "text",
    text: STATIC_SYSTEM_TEXT,
    cache_control: { type: "ephemeral" },
  };
}

/**
 * Dynamic system block: canvas shapes, selected elements
 */
export function buildDynamicSystemBlock(
  canvasContext: CanvasContext,
  brandContext?: BrandContext,
  modelPreferences?: AgentModelPreferences,
  moodboardContext?: MoodboardContext,
): TextBlockParam {
  const parts: string[] = [];

  if (canvasContext.shapes.length > 0) {
    parts.push(formatShapesSummary(canvasContext.shapes));
  } else {
    parts.push("\n## Current Canvas\nThe canvas is empty.");
  }

  if (canvasContext.selectedShapeIds.length > 0) {
    parts.push(
      `\n## Selected Elements\nThe user has selected: ${canvasContext.selectedShapeIds.join(", ")}`,
    );
  }

  if (brandContext) {
    parts.push(formatBrandContext(brandContext));
  }
  if (moodboardContext) {
    parts.push(formatMoodboardContext(moodboardContext));
  }

  const modelPreferenceText = formatModelPreferences(modelPreferences);
  if (modelPreferenceText) {
    parts.push(modelPreferenceText);
  }

  return {
    type: "text",
    text: parts.join("\n"),
  };
}

export function buildBudgetedDynamicSystemBlock(
  canvasContext: CanvasContext,
  brandContext?: BrandContext,
  modelPreferences?: AgentModelPreferences,
  options: {
    recentSteps?: AgentRecentStepSummary[];
    moodboardContext?: MoodboardContext;
    referenceImages?: string[];
    maxContextChars?: number;
  } = {},
): { block: TextBlockParam; budget: AgentContextBudget } {
  const budget = buildContextBudget({
    canvasContext,
    brandContext,
    moodboardContext: options.moodboardContext,
    referenceImages: options.referenceImages,
    modelPreferences,
    recentSteps: options.recentSteps,
    maxContextChars: options.maxContextChars,
  });
  return { block: { type: "text", text: budget.text }, budget };
}

/**
 * Build system prompt as plain string (for tests and backward compat)
 */
export function buildSystemPrompt(
  canvasContext: CanvasContext,
  brandContext?: BrandContext,
  modelPreferences?: AgentModelPreferences,
  moodboardContext?: MoodboardContext,
): string {
  return `${STATIC_SYSTEM_TEXT}\n${buildDynamicSystemBlock(canvasContext, brandContext, modelPreferences, moodboardContext).text}`;
}

function formatModelPreferences(modelPreferences?: AgentModelPreferences): string {
  if (!modelPreferences?.imageModelId && !modelPreferences?.videoModelId) return "";
  const lines = [
    "\n## Model Preferences",
    "The user selected these generation models for this request. The server will apply them when generation tools run.",
  ];
  if (modelPreferences.imageModelId) {
    lines.push(`- Image model: ${modelPreferences.imageModelId}`);
  }
  if (modelPreferences.videoModelId) {
    lines.push(`- Video model: ${modelPreferences.videoModelId}`);
  }
  return lines.join("\n");
}

function formatShapesSummary(shapes: SimpleShape[]): string {
  const typeCounts: Record<string, number> = {};
  for (const shape of shapes) {
    typeCounts[shape.type] = (typeCounts[shape.type] || 0) + 1;
  }

  const summary = Object.entries(typeCounts)
    .map(([type, count]) => `${count} ${type}`)
    .join(", ");

  const shapeList = shapes
    .map((s) => {
      let info = `- [${s.id}] ${s.type} at (${s.x}, ${s.y}) size ${s.w}x${s.h}`;
      if (s.props && Object.keys(s.props).length > 0) {
        info += ` props: ${JSON.stringify(s.props)}`;
      }
      return info;
    })
    .join("\n");

  return `\n## Current Canvas\nTotal: ${shapes.length} shapes (${summary})\n${shapeList}`;
}

function formatBrandContext(brandContext: BrandContext): string {
  const colors = brandContext.colors
    .map((color) => {
      const label = color.name ? `${color.name}: ${color.hex}` : color.hex;
      return color.usage ? `${label} (${color.usage})` : label;
    })
    .join(", ");
  const fonts = brandContext.typography.fontFamilies?.join(", ") || "Not specified";
  const mustUse = brandContext.mustUse.length > 0 ? brandContext.mustUse.join("; ") : "None";
  const avoid = brandContext.avoid.length > 0 ? brandContext.avoid.join("; ") : "None";
  const priorityRules =
    brandContext.priorityRules.length > 0 ? brandContext.priorityRules.join("; ") : "None";
  const references = formatBrandReferences(brandContext);
  const referenceStrategy = stripEmbeddedImageData(brandContext.agentSummary.referenceStrategy);
  const promptPrefix = stripEmbeddedImageData(brandContext.agentSummary.promptPrefix);
  const negativePrompt = stripEmbeddedImageData(brandContext.agentSummary.negativePrompt);
  const missingInfoPolicy = brandContext.agentSummary.missingInfoPolicy || "Ask only when needed.";

  return `\n## Brand Context
Apply this brand context by default when writing prompts for image or video generation.
- Brand name: ${brandContext.brandName}
- Positioning: ${brandContext.positioning}
- Colors: ${colors || "Not specified"}
- Typography: ${fonts}; ${brandContext.typography.personality}
- Type hierarchy: ${brandContext.typography.hierarchyNotes || "Not specified"}
- Graphic language: ${formatGraphicLanguage(brandContext)}
- Layout system: ${formatLayoutSystem(brandContext)}
- Voice: ${formatVoice(brandContext)}
- Must use: ${mustUse}
- Avoid: ${avoid}
- Priority rules: ${priorityRules}
- Visual references: ${references}
- Reference strategy: ${referenceStrategy}
- Prompt prefix: ${promptPrefix}
- Negative prompt guidance: ${negativePrompt || "None"}
- Missing-info policy: ${missingInfoPolicy}

Brand rules:
- Default to this brand context for generated image and video prompts.
- If visual references are marked for generation, they will be attached automatically; use them as logo/style/layout guidance.
- For text-heavy assets, apply the voice, headline style, forbidden words, and CTA guidance.
- Do not repeat large brand settings back to the user; summarize only what is relevant.
- If the user's explicit request conflicts with the brand context, prioritize the user's explicit request and briefly mention the deviation.`;
}

function formatMoodboardContext(moodboardContext: MoodboardContext): string {
  const summary = stripEmbeddedImageData(moodboardContext.styleSummary);
  return `\n## Moodboard Context
The user has selected the moodboard "${moodboardContext.name}" for generation.
- Style summary: ${summary || "Not specified"}
- Reference image count: ${moodboardContext.referenceImages.length}

Moodboard rules:
- Treat this as loose visual taste: color, lighting, texture, medium, composition tendency, and mood.
- Do not treat moodboard images as guaranteed object identity or exact layout.
- The backend will attach available moodboard references automatically when generation tools run.
- If the user's explicit request conflicts with the moodboard, prioritize the user's explicit request.`;
}

function formatGraphicLanguage(brandContext: BrandContext): string {
  const parts = [
    brandContext.graphicLanguage.shapes.length
      ? `shapes: ${brandContext.graphicLanguage.shapes.join(", ")}`
      : "",
    brandContext.graphicLanguage.iconStyle
      ? `icons: ${brandContext.graphicLanguage.iconStyle}`
      : "",
    brandContext.graphicLanguage.textureNotes
      ? `textures: ${brandContext.graphicLanguage.textureNotes}`
      : "",
    brandContext.graphicLanguage.illustrationStyle
      ? `illustration: ${brandContext.graphicLanguage.illustrationStyle}`
      : "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join("; ") : "Not specified";
}

function formatLayoutSystem(brandContext: BrandContext): string {
  const parts = [
    brandContext.layoutSystem.preferredFormats.length
      ? `formats: ${brandContext.layoutSystem.preferredFormats.join(", ")}`
      : "",
    brandContext.layoutSystem.composition
      ? `composition: ${brandContext.layoutSystem.composition}`
      : "",
    brandContext.layoutSystem.density ? `density: ${brandContext.layoutSystem.density}` : "",
    brandContext.layoutSystem.logoPlacement
      ? `logo placement: ${brandContext.layoutSystem.logoPlacement}`
      : "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join("; ") : "Not specified";
}

function formatVoice(brandContext: BrandContext): string {
  const parts = [
    brandContext.voice.tone.length ? `tone: ${brandContext.voice.tone.join(", ")}` : "",
    brandContext.voice.commonWords.length
      ? `common words: ${brandContext.voice.commonWords.join(", ")}`
      : "",
    brandContext.voice.forbiddenWords.length
      ? `forbidden words: ${brandContext.voice.forbiddenWords.join(", ")}`
      : "",
    brandContext.voice.headlineStyle ? `headline: ${brandContext.voice.headlineStyle}` : "",
    brandContext.voice.ctaStyle ? `CTA: ${brandContext.voice.ctaStyle}` : "",
  ].filter(Boolean);
  return parts.length > 0 ? parts.join("; ") : "Not specified";
}

function formatBrandReferences(brandContext: BrandContext): string {
  const usableReferences = brandContext.references.filter(
    (reference) => reference.useAsGenerationReference,
  );
  if (usableReferences.length === 0) return "None";
  return usableReferences
    .map((reference) => {
      const label = stripEmbeddedImageData(reference.note?.trim() || reference.type);
      return `${reference.type}: ${label}`;
    })
    .join("; ");
}

function stripEmbeddedImageData(value: string) {
  return value.replace(/data:[^\s"'<>)]*;base64,[A-Za-z0-9+/=]+/gi, "[image reference]");
}

/**
 * Build messages array from chat history and current message
 */
export function buildMessages(
  chatHistory: ChatMessage[],
  currentMessage: string,
  canvasContext: CanvasContext,
): Array<{ role: "user" | "assistant"; content: string }> {
  const messages: Array<{ role: "user" | "assistant"; content: string }> = [];

  // Add chat history (last 20 messages max to control token usage)
  const recentHistory = chatHistory.slice(-20);
  for (const msg of recentHistory) {
    const textContent = formatHistoryMessageContent(msg.content);
    if (!textContent.trim()) continue;
    messages.push({ role: msg.role, content: textContent });
  }

  // Add current message with canvas context summary
  const contextNote =
    canvasContext.shapes.length > 0
      ? `\n\n[Canvas: ${canvasContext.shapes.length} shapes on canvas]`
      : "\n\n[Canvas: empty]";

  // Enrich with selected shape details
  const selectionNote = formatSelectedShapes(canvasContext);

  messages.push({
    role: "user",
    content: currentMessage + contextNote + selectionNote,
  });

  return messages;
}

function formatHistoryMessageContent(content: ChatMessage["content"]): string {
  if (typeof content === "string") return content;

  return content
    .map((segment) => {
      if (segment.type === "text") return segment.content;
      if (segment.type === "generation_task") return formatGenerationTaskHistorySegment(segment);
      if (segment.type === "references") return formatReferencesHistorySegment(segment);
      return "";
    })
    .filter((text) => text.trim().length > 0)
    .join("\n");
}

function formatGenerationTaskHistorySegment(
  segment: Extract<AgentMessageSegment, { type: "generation_task" }>,
): string {
  const parts = [
    `[Generation task ${segment.taskId}]`,
    `${segment.mediaType}`,
    `status=${segment.status}`,
    segment.aspectRatio ? `aspectRatio=${segment.aspectRatio}` : "",
    segment.results ? `results=${segment.results.length}` : "",
    segment.prompt ? `prompt="${truncateInlineText(segment.prompt, 360)}"` : "",
  ].filter(Boolean);

  const sizes = (segment.results ?? [])
    .map((result) =>
      typeof result.width === "number" && typeof result.height === "number"
        ? `${result.width}x${result.height}`
        : "",
    )
    .filter(Boolean);

  if (sizes.length > 0) {
    parts.push(`resultSizes=${Array.from(new Set(sizes)).join(",")}`);
  }

  return parts.join(" ");
}

function formatReferencesHistorySegment(
  segment: Extract<AgentMessageSegment, { type: "references" }>,
): string {
  const items = segment.items.map((item) => {
    const parts = [
      item.label || item.id,
      `source=${item.source}`,
      item.mediaType ? `mediaType=${item.mediaType}` : "",
      item.shapeId ? `shapeId=${item.shapeId}` : "",
      item.url ? `url=${item.url}` : "",
    ].filter(Boolean);
    return `- ${parts.join(" ")}`;
  });
  return `[User references]\n${items.join("\n")}`;
}

function truncateInlineText(text: string, maxLength: number): string {
  return text.length > maxLength ? `${text.slice(0, maxLength)}...` : text;
}

/**
 * Format detailed info for selected shapes, injected into user message
 */
function formatSelectedShapes(canvasContext: CanvasContext): string {
  if (canvasContext.selectedShapeIds.length === 0) return "";

  const selectedSet = new Set(canvasContext.selectedShapeIds);
  const details: string[] = [];

  for (const shape of canvasContext.shapes) {
    if (!selectedSet.has(shape.id)) continue;

    let desc = `${shape.id} (${shape.type}, ${shape.w}x${shape.h}`;
    if (shape.props) {
      const propsStr = Object.entries(shape.props)
        .map(([k, v]) => `${k}: ${typeof v === "string" ? `"${v}"` : v}`)
        .join(", ");
      if (propsStr) desc += `, ${propsStr}`;
    }
    desc += ")";
    details.push(desc);
  }

  if (details.length === 0) return "";
  return `\n[Selected: ${details.join(", ")}]`;
}
