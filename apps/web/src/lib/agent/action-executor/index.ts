/**
 * Agent Action Executor
 * Maps each agent action type to tldraw editor operations
 */

import type { AgentAction, ParseScriptStartAction } from "@repo/shared";
import { type Editor, type TLShapeId } from "tldraw";
import { SCRIPT_SHAPE_TYPE } from "@/lib/shapes/script/script-types";
import {
  executeGenerateImageError,
  executeGenerateImageResult,
  executeGenerateImageStart,
} from "./image-actions";
import {
  executeCreateScript,
  executeUpdateScript,
  executeParseScriptError,
  executeParseScriptResult,
} from "./script-actions";
import {
  executeArrangeShapes,
  executeCreateCharacterCard,
  executeDeleteShape,
  executeMoveShape,
  executeSelectShape,
  executeUpdateCharacterCard,
} from "./shape-actions";
import {
  executeGenerateVideoError,
  executeGenerateVideoResult,
  executeGenerateVideoStart,
} from "./video-actions";

interface ExecuteContext {
  editor: Editor;
}

/**
 * Execute a single agent action on the canvas
 * Returns true if the action was executed successfully
 */
export function executeAction(action: AgentAction, { editor }: ExecuteContext): boolean {
  switch (action._type) {
    case "message":
      // Message actions are handled by the SSE client, not the executor
      return true;

    case "create_character_card":
      return executeCreateCharacterCard(action, editor);

    case "update_character_card":
      return executeUpdateCharacterCard(action, editor);

    case "move_shape":
      return executeMoveShape(action, editor);

    case "delete_shape":
      return executeDeleteShape(action, editor);

    case "select_shape":
      return executeSelectShape(action, editor);

    case "generate_image":
      // LLM-only action, should not reach frontend directly
      return true;

    case "arrange_shapes":
      return executeArrangeShapes(action, editor);

    case "generate_image_start":
      return executeGenerateImageStart(action, editor);

    case "generate_image_result":
      executeGenerateImageResult(action, editor);
      return true;

    case "generate_image_error":
      return executeGenerateImageError(action, editor);

    case "generate_video":
      // LLM-only action, should not reach frontend directly
      return true;

    case "generate_video_start":
      return executeGenerateVideoStart(action, editor);

    case "generate_video_result":
      return executeGenerateVideoResult(action, editor);

    case "generate_video_error":
      return executeGenerateVideoError(action, editor);

    case "create_script":
      return executeCreateScript(action, editor);

    case "update_script":
      return executeUpdateScript(action, editor);

    case "parse_script":
      // LLM-only action, should not reach frontend directly
      return true;

    case "parse_script_start": {
      const scriptAction = action as ParseScriptStartAction;
      if (scriptAction.scriptShapeId) {
        const scriptShape = editor.getShape(scriptAction.scriptShapeId as TLShapeId);
        if (scriptShape && scriptShape.type === SCRIPT_SHAPE_TYPE) {
          editor.updateShape({
            id: scriptShape.id,
            type: SCRIPT_SHAPE_TYPE,
            props: { isGenerating: true },
          });
        }
      }
      return true;
    }

    case "parse_script_result":
      return executeParseScriptResult(action, editor);

    case "parse_script_error":
      return executeParseScriptError(action, editor);

    default:
      console.warn("[Agent] Unknown action type:", (action as { _type: string })._type);
      return false;
  }
}
