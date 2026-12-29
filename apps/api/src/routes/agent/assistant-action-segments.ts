import type { AgentMessageSegment } from "@repo/shared";
import type { ToolExecutionStatus } from "./emit-action";

const TOOL_ACTION_LABELS: Record<string, string> = {
  search_tools: "检索工具",
  web_search: "搜索网页",
  web_fetch: "读取网页",
  read_canvas: "查看画布",
  read_flow: "读取节点",
  inspect_media: "查看画面",
  list_models: "查看模型",
  edit_flow: "修改画布",
  edit_film: "剪辑影片",
  request_film_audio: "申请生成影片音频",
  edit_media: "申请编辑素材",
  run_nodes: "申请生成",
  arrange_shapes: "排列元素",
  create_character: "创建角色",
  create_script: "创建脚本",
  decompose_image: "拆分图层",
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
    .filter((status) => !status.duplicate)
    .filter((status) => status.durationMs !== undefined || !status.errorCode?.startsWith("MODEL_"))
    .map((status): AgentMessageSegment => {
      let actionStatus = status.status;
      if (status.generationTask) actionStatus = "success";
      if (actionStatus === "retry") actionStatus = "error";
      const action = {
        type: status.toolName,
        toolCallId: status.toolCallId,
        labelKey: status.labelKey,
        durationMs: status.durationMs,
        label: TOOL_ACTION_LABELS[status.toolName] ?? status.toolName,
        // The tool has submitted a job; its media result has a separate task status.
        status: actionStatus,
        error: status.error,
        errorCode: status.errorCode,
        errorDetails: status.errorDetails,
        taskId: status.taskId,
        webSearch: status.webSearch,
        webFetch: status.webFetch,
      };
      return { type: "action", action };
    });
}
