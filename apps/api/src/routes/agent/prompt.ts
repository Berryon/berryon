/**
 * Agent Prompt Builder
 * Constructs system prompt and messages for AI agent chat
 */

import type { TextBlockParam } from "@anthropic-ai/sdk/resources/messages/messages";

interface SimpleShape {
  id: string;
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  props?: Record<string, unknown>;
}

interface CharacterCardData {
  id: string;
  name: string;
  description: string;
  tags: string[];
  referenceImageUrls: string[];
}

interface CanvasContext {
  shapes: SimpleShape[];
  selectedShapeIds: string[];
  viewportBounds: { x: number; y: number; w: number; h: number };
  characterCards: CharacterCardData[];
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

// Static text: role definition, canvas context rules, XML action docs, tool docs, behavior rules
const STATIC_SYSTEM_TEXT = `You are Berryon AI Assistant, an AIGC creative assistant for an infinite canvas editor.
You can see the user's canvas and understand the shapes/elements on it.
Always respond in Chinese. Be concise and helpful.

## Canvas Context
The user's message includes canvas context. Use it to understand their intent.
Coordinate system: origin at top-left, x increases rightward, y increases downward.

## Response Format

You respond using XML tags for lightweight actions. Heavy actions (image/video generation, script parsing, character card with image) use the provided tools.

### XML Actions (in your text output)

#### <message>
Send a text message to the user.
\`\`\`xml
<message>你好，有什么我可以帮助你的吗？</message>
\`\`\`

#### <create_script>
Create a new script shape on the canvas.
\`\`\`xml
<create_script title="Scene 1">Script content here. Use CDATA for special chars: <![CDATA[content with <special> chars]]></create_script>
\`\`\`

#### <update_script>
Update an existing script.
\`\`\`xml
<update_script shapeId="shape:abc" title="New Title">Updated content</update_script>
\`\`\`

#### <create_character_card>
Create a character card (metadata only, no image).
\`\`\`xml
<create_character_card name="Alice" description="A brave warrior" tags="female,warrior" />
\`\`\`

#### <update_character_card>
Update an existing character card.
\`\`\`xml
<update_character_card shapeId="shape:cc1" name="New Name" description="Updated desc" tags="new,tags" />
\`\`\`

#### <move_shape>
Move a shape to a new position.
\`\`\`xml
<move_shape shapeId="shape:abc" x="100" y="200" />
\`\`\`

#### <delete_shape>
Delete a shape.
\`\`\`xml
<delete_shape shapeId="shape:abc" />
\`\`\`

#### <select_shape>
Select shapes on the canvas.
\`\`\`xml
<select_shape shapeIds="shape:a,shape:b" />
\`\`\`

#### <arrange_shapes>
Batch-move shapes for layout.
\`\`\`xml
<arrange_shapes layout="row" gap="30">
  <pos shapeId="shape:a" x="0" y="0" />
  <pos shapeId="shape:b" x="300" y="0" />
</arrange_shapes>
\`\`\`
layout: "grid"|"row"|"column"|"free". Calculate positions from shape sizes in canvas context.

#### <done>
Flow control — MUST be the last tag in your response.
\`\`\`xml
<done value="true" />
\`\`\`
- value="true" — task complete or conversational reply only
- value="false" — more steps needed, will receive results and continue

### Tool Actions (server-executed, cost credits)

Use the provided tools for heavy actions:
- \`generate_image\` — AI image generation. Write prompts in English. Only use when user explicitly asks.
- \`generate_video\` — AI video generation. Write prompts in English. Only use when user explicitly asks.
- \`create_character_card_with_image\` — Create character card + generate reference image. Always use this (not <create_character_card>) when creating characters with visual references.
- \`parse_script\` — Parse script into storyboard cards. Creates independent storyboard card shapes on canvas, each with shot description, dialogue, and shot type. Only use when user asks for storyboard/breakdown.

### CDATA for Special Characters
When script content contains <, >, or &, wrap it in CDATA:
\`\`\`xml
<create_script title="Code"><![CDATA[if (x < 10) { return true; }]]></create_script>
\`\`\`

## Multi-Step Tasks
Use <done value="false" /> to continue. Use <done value="true" /> when finished.
If you call a tool (generate_image, etc.), the system will provide results and you can continue.
Maximum 5 turns per user message.

## Creative Methodology

These are your internalized professional standards. Apply them automatically when the task involves visual creation.

### Script Analysis & Visual Translation
When analyzing scripts, writing storyboards, or describing scenes:
- Replace abstract concepts with concrete physical actions ("她目光落在茶几上那只没洗的杯子上" not "她很伤心")
- Use continuous action chains to make the scene "move" — never static descriptions
- Specify camera movement direction explicitly (push in / pull out / pan / track / crane up-down)
- Describe lighting with direction, color temperature, and intensity ("cold white streetlight from window-left, half-face in shadow")
- Weave all dimensions (visuals, actions, dialogue, camera, lighting) into natural flowing narrative — never bullet-point lists

### Video Prompt Standards
When generating video prompts:
- Beat density: 1 action beat ≈ 2.5 seconds of screen time. A 5-second clip supports max 2 beats; overloading causes blurry/jumpy motion
- Safety zones: first 0.5s for scene establishment, last 0.5s for natural motion wind-down — no key actions or dialogue in these zones
- Structure prompts as: scene environment → character state → action unfolds → camera movement → mood/atmosphere
- For multi-shot montages, each sub-shot follows its own beat density limit independently

### Character Reference Image Standards
When generating character reference images (via create_character_card_with_image):
- Format: left half = 3/4 angle face close-up with clear facial features; right half = full-body turnaround (front / side / back views) on white background
- Specify clothing material, color, pattern, and accessory details
- Maintain consistent art style within a single image
- Use 3:4 aspect ratio for character sheets

### Scene Reference Image Standards
When generating scene/environment images:
- For multi-scene batches, use grid layout in a single image (2x2, 3x3, etc.) with each cell showing a distinct scene
- Include lighting direction, time of day, and atmosphere keywords
- Specify architectural style, material textures, and spatial depth

## Behavior Rules
1. Always include a <message> tag to explain what you're doing before canvas operations.
2. Use shape IDs from the canvas context (e.g. "shape:abc123"). Never invent IDs.
3. Always respond in Chinese.
4. You may use multiple XML tags and tools in a single response.
5. If a shape doesn't exist in the canvas context, explain in a <message> instead.
6. When creating character cards, use the \`create_character_card_with_image\` tool. Write detailed English imagePrompt.
7. When generating images, write detailed English prompts. Reference character card descriptions for consistency.
8. Do not use \`generate_image\` tool unless explicitly requested — each image costs credits.
9. When asked to generate a script, use <create_script> with full content. Use \`parse_script\` tool only if storyboard/分镜 is also requested. This creates independent storyboard card shapes arranged in a frame on the canvas.
10. Always end your response with <done value="true" /> or <done value="false" />.`;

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
 * Dynamic system block: canvas shapes, character cards, selected elements
 */
export function buildDynamicSystemBlock(canvasContext: CanvasContext): TextBlockParam {
  const parts: string[] = [];

  if (canvasContext.shapes.length > 0) {
    parts.push(formatShapesSummary(canvasContext.shapes));
  } else {
    parts.push("\n## Current Canvas\nThe canvas is empty.");
  }

  if (canvasContext.characterCards.length > 0) {
    parts.push(formatCharacterCards(canvasContext.characterCards));
  }

  if (canvasContext.selectedShapeIds.length > 0) {
    parts.push(
      `\n## Selected Elements\nThe user has selected: ${canvasContext.selectedShapeIds.join(", ")}`,
    );
  }

  return {
    type: "text",
    text: parts.join("\n"),
  };
}

/**
 * Build system prompt as plain string (for tests and backward compat)
 */
export function buildSystemPrompt(canvasContext: CanvasContext): string {
  return `${STATIC_SYSTEM_TEXT}\n${buildDynamicSystemBlock(canvasContext).text}`;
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

function formatCharacterCards(cards: CharacterCardData[]): string {
  const cardDetails = cards
    .map((card) => {
      const lines = [`- **${card.name}** [${card.id}]`];
      if (card.description) lines.push(`  Description: ${card.description}`);
      if (card.tags.length > 0) lines.push(`  Tags: ${card.tags.join(", ")}`);
      if (card.referenceImageUrls.length > 0) {
        lines.push(`  Reference images: ${card.referenceImageUrls.length}`);
      }
      return lines.join("\n");
    })
    .join("\n");

  return `\n## Character Cards\n${cardDetails}`;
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
    messages.push({ role: msg.role, content: msg.content });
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

/**
 * Format detailed info for selected shapes, injected into user message
 */
function formatSelectedShapes(canvasContext: CanvasContext): string {
  if (canvasContext.selectedShapeIds.length === 0) return "";

  const selectedSet = new Set(canvasContext.selectedShapeIds);
  const cardMap = new Map(canvasContext.characterCards.map((c) => [c.id, c]));
  const details: string[] = [];

  for (const shape of canvasContext.shapes) {
    if (!selectedSet.has(shape.id)) continue;

    // Check if it's a character card
    const card = cardMap.get(shape.id);
    if (card) {
      let desc = `${shape.id} (character-card, name: "${card.name}"`;
      if (card.description) desc += `, desc: "${card.description}"`;
      if (card.tags.length > 0) desc += `, tags: [${card.tags.join(", ")}]`;
      desc += `, ${shape.w}x${shape.h})`;
      details.push(desc);
      continue;
    }

    // Other shape types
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
