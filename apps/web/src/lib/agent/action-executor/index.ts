/**
 * Agent Action Executor
 * Maps each agent action type to tldraw editor operations
 */

import type { AgentAction } from "@repo/shared";
import type { Editor } from "tldraw";
import { useAgentStore } from "@/stores/use-agent-store";
import { useAIStore } from "@/stores/use-ai-store";
import { executeBrandBoard } from "./brand-board";
import { executeGenerationTaskSubmitted } from "./image-actions";
import { executeCreateScript, executeUpdateScript } from "./script-actions";
import { executeArrangeShapes, executeMoveShape, executeSelectShape } from "./shape-actions";

interface ExecuteContext {
  editor: Editor;
}

/**
 * Execute a single agent action on the canvas
 * Returns true if the action was executed successfully
 */
export function executeAction(
  action: AgentAction,
  { editor }: ExecuteContext,
): boolean | Promise<boolean> {
  switch (action._type) {
    case "message":
      // Message actions are handled by the SSE client, not the executor
      return true;

    case "move_shape":
      return executeMoveShape(action, editor);

    case "select_shape":
      return executeSelectShape(action, editor);

    case "generate_image":
      // LLM-only action, should not reach frontend directly
      return true;

    case "arrange_shapes":
      return executeArrangeShapes(action, editor);

    case "generate_video":
      // LLM-only action, should not reach frontend directly
      return true;

    case "generation_task_submitted":
      return executeGenerationTaskSubmitted(action, editor);

    case "create_brand_board":
      return executeBrandBoard(
        action,
        editor,
        () =>
          useAgentStore.getState().editorRef === editor &&
          useAIStore.getState().projectId === action.projectId,
      );

    case "create_script":
      return executeCreateScript(action, editor);

    case "update_script":
      return executeUpdateScript(action, editor);

    default:
      console.warn("[Agent] Unknown action type:", (action as { _type: string })._type);
      return false;
  }
}
