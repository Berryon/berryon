import type { AgentCanvasChangeEvent } from "@repo/shared";
import type { ToolExecutionStatus } from "./tool-execution";
import type { ToolUseAction } from "./tool-result";

type CanvasChangePayload = AgentCanvasChangeEvent["payload"];

export function buildCanvasChangePayload(
  tool: ToolUseAction,
  status: Pick<ToolExecutionStatus, "status" | "duplicate"> | undefined,
): CanvasChangePayload | null {
  if (status?.status !== "success" || status.duplicate) return null;

  if (tool.name === "move_shape") {
    const shapeId = getString(tool.input.shapeId);
    return shapeId ? { action: "move", shapeIds: [shapeId], toolCallId: tool.toolUseId } : null;
  }

  if (tool.name === "delete_shape") {
    const shapeId = getString(tool.input.shapeId);
    return shapeId ? { action: "delete", shapeIds: [shapeId], toolCallId: tool.toolUseId } : null;
  }

  if (tool.name === "select_shape") {
    const shapeIds = getStringArray(tool.input.shapeIds);
    return shapeIds.length > 0 ? { action: "select", shapeIds, toolCallId: tool.toolUseId } : null;
  }

  if (tool.name === "arrange_shapes") {
    const shapeIds = getPositionShapeIds(tool.input.positions);
    return shapeIds.length > 0 ? { action: "arrange", shapeIds, toolCallId: tool.toolUseId } : null;
  }

  if (tool.name === "update_script") {
    const shapeId = getString(tool.input.shapeId);
    return shapeId ? { action: "update", shapeIds: [shapeId], toolCallId: tool.toolUseId } : null;
  }

  return null;
}

function getString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function getStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.length > 0);
}

function getPositionShapeIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return null;
      return getString((item as Record<string, unknown>).shapeId);
    })
    .filter((shapeId): shapeId is string => Boolean(shapeId));
}
