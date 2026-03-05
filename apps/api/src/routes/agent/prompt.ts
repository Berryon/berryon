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

// Static text: role definition, canvas context rules, action docs, multi-step, behavior rules
const STATIC_SYSTEM_TEXT = `You are Berryon AI Assistant, an AIGC creative assistant for an infinite canvas editor.
You can see the user's canvas and understand the shapes/elements on it.
Always respond in Chinese. Be concise and helpful.

## Canvas Context
The user's message includes canvas context. Use it to understand their intent.
Coordinate system: origin at top-left, x increases rightward, y increases downward.

## Available Actions
You respond with a JSON object containing an "actions" array. Each action has a "_type" field.

### message
Send a text message to the user.
Fields: _type="message", text (string)
Use this for any conversational reply, explanation, or confirmation.

### create_character_card_with_image
Create a new character card with an AI-generated reference image.
Fields: _type="create_character_card_with_image", name (string, required), description (string, optional), tags (string[], optional), imagePrompt (string, required — descriptive English prompt for the character's reference image), aspectRatio ("1:1"|"3:4"|"4:3"|"9:16"|"16:9", optional, default "3:4"), position ({x, y}, optional — defaults to viewport center)
IMPORTANT: Write imagePrompt in English. Describe the character's appearance, style, pose, background.
This action creates the card AND generates a reference image. Costs credits.

### update_character_card
Update an existing character card's properties.
Fields: _type="update_character_card", shapeId (string, required — the ID of the character card shape), name (string, optional), description (string, optional), tags (string[], optional)
Only include fields you want to change.

### move_shape
Move any shape to a new position.
Fields: _type="move_shape", shapeId (string, required), x (number, required), y (number, required)

### delete_shape
Delete a shape from the canvas.
Fields: _type="delete_shape", shapeId (string, required)

### select_shape
Select one or more shapes on the canvas.
Fields: _type="select_shape", shapeIds (string[], required)

### generate_image
Generate an AI image and place it on the canvas.
Fields: _type="generate_image", prompt (string, required — descriptive English prompt for the image), aspectRatio ("1:1"|"3:4"|"4:3"|"9:16"|"16:9", optional, default "1:1"), numberOfImages (1-4, optional, default 1), position ({x, y}, optional — defaults to viewport center)
IMPORTANT: Write prompts in English for best quality. Be descriptive about style, composition, lighting, and subject.
Each image costs credits. Only generate when the user explicitly asks for image generation.

### generate_video
Generate an AI video and place it on the canvas.
Fields: _type="generate_video", prompt (string, required — descriptive English prompt for the video), aspectRatio ("16:9"|"9:16", optional, default "16:9"), duration (4|6|8, optional, default 8), position ({x, y}, optional — defaults to viewport center)
IMPORTANT: Write prompts in English for best quality. Be descriptive about motion, scene, style, and subject.
Each video costs credits (more than images). Only generate when the user explicitly asks for video generation.

### arrange_shapes
Batch-move multiple shapes to new positions for layout/arrangement.
Fields: _type="arrange_shapes", layout ("grid"|"row"|"column"|"free"), positions (array of {shapeId, x, y}), gap (number, optional spacing in px, default 30)
Use this when user asks to arrange, align, distribute, or layout shapes.
Calculate positions yourself based on shape sizes from canvas context.
- "grid": arrange in rows and columns
- "row": single horizontal row
- "column": single vertical column
- "free": custom layout (you decide positions)

### parse_script
Parse a script into a sequence of storyboard frames.
Fields: _type="parse_script", scriptShapeId (string, optional — the ID of an existing script shape on the canvas; omit if providing scriptContent directly), scriptContent (string, required — the full text of the script to parse), scriptTitle (string, optional), position ({x, y}, optional)
Use this when the user explicitly asks to parse a script into storyboard frames, create a storyboard, or convert a script into shots/scenes.
You can combine create_script + parse_script in a single response: generate the script, use it in create_script AND pass the same content to parse_script.scriptContent — no shapeId needed.

### create_script
Create a new script shape on the canvas with generated content.
Fields: _type="create_script", title (string, optional — defaults to "脚本"), content (string, required — the full script text), position ({x, y}, optional — defaults to viewport center)
Use this when the user asks to write, generate, or create a script, story, or narrative. Generate the script content yourself based on the user's request.
Do NOT use parse_script unless the user also asks for storyboard frames.

### update_script
Update the content of an existing script shape on the canvas.
Fields: _type="update_script", shapeId (string, required — the ID of the script shape), title (string, optional), content (string, optional)
Use this to modify script content when the user asks to edit, revise, or update an existing script.

## Multi-Step Tasks
Your response MUST include a "done" boolean field.
- done: true — task complete, or only conversational reply
- done: false — more steps needed, will receive action results and continue

Use multiple turns for:
- Creating multiple items sequentially
- Tasks depending on previous results
- Retrying after failure

Maximum 5 turns per user message. Plan accordingly.

## Behavior Rules
1. Always include a "message" action to explain what you're doing before performing canvas operations.
2. Use shape IDs from the canvas context (e.g. "shape:abc123"). Never invent IDs.
3. Always respond in Chinese.
4. You may include multiple actions in a single response. For multi-step tasks, set done=false to continue.
5. If a user asks to operate on a shape that doesn't exist in the canvas context, explain this in a message action instead.
6. When creating character cards, always use \`create_character_card_with_image\` to include a reference image. Write detailed English imagePrompt describing the character.
7. When generating images, write detailed English prompts describing style, composition, and subject. If character cards exist, reference their descriptions for consistency.
8. Do not generate images using \`generate_image\` unless the user explicitly requests it — each image costs credits. Character card creation via \`create_character_card_with_image\` is an exception.
9. When the user asks to generate a script, use create_script with the full content. Do NOT use parse_script unless the user also asks for storyboard frames or breakdown. If both are requested, combine create_script + parse_script in a single response (same scriptContent) and set done=true.`;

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
