import type { AgentMessageSegment } from "@repo/shared";
import type { ToolExecutionStatus } from "./emit-action";

const TOOL_ACTION_LABELS: Record<string, string> = {
  arrange_shapes: "排列元素",
  create_character: "创建角色",
  create_script: "创建脚本",
  delete_shape: "删除元素",
  generate_image: "生成图片",
  generate_video: "生成视频",
  move_shape: "移动元素",
  select_shape: "选中元素",
  update_script: "更新脚本",
};

export function buildAssistantActionSegments(
  statuses: ToolExecutionStatus[],
): AgentMessageSegment[] {
  return statuses
    .filter((status) => status.status === "error" && !status.errorCode?.startsWith("MODEL_"))
    .map((status): AgentMessageSegment => {
      const action = {
        type: status.toolName,
        label: TOOL_ACTION_LABELS[status.toolName] ?? status.toolName,
        status: "error" as const,
        error: status.error,
        errorCode: status.errorCode,
        errorDetails: status.errorDetails,
        taskId: status.taskId,
      };
      return { type: "action", action };
    });
}
