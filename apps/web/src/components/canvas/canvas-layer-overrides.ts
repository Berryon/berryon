import type { TLUiOverrides } from "tldraw";
import { flipSelectedImageShapes } from "@/hooks/use-keyboard-shortcuts";
import { i18n } from "@/i18n";
import { duplicateShapesWithOffset } from "@/lib/canvas-duplicate";
import {
  activateCanvasTextTool,
  groupLayers,
  reorderLayers,
  ungroupLayers,
} from "@/lib/canvas-layer-actions";
import { useCanvasRailStore } from "@/stores/use-canvas-rail-store";

export const canvasLayerOverrides: TLUiOverrides = {
  tools(editor, tools) {
    if (tools.select) {
      const baseSelect = tools.select.onSelect;
      tools.select = {
        ...tools.select,
        kbd: undefined,
        onSelect: (source) => {
          useCanvasRailStore.getState().setCommentToolActive(false);
          baseSelect?.(source);
        },
      };
    }
    tools.text = { ...tools.text, onSelect: () => activateCanvasTextTool(editor) };
    // The body listener in tldraw runs before our window listener. A creates an image card.
    if (tools.arrow) tools.arrow = { ...tools.arrow, kbd: undefined };
    return tools;
  },
  actions(editor, actions) {
    const ordering = {
      "bring-to-front": "front",
      "bring-forward": "forward",
      "send-backward": "backward",
      "send-to-back": "back",
    } as const;
    for (const [id, action] of Object.entries(ordering))
      actions[id] = { ...actions[id], onSelect: () => reorderLayers(editor, action) };
    actions.group = {
      ...actions.group,
      onSelect: () => {
        if (editor.getOnlySelectedShape()?.type === "group") ungroupLayers(editor);
        else groupLayers(editor, () => window.confirm(i18n.t("canvas:layers.groupOrderWarning")));
      },
    };
    actions.ungroup = { ...actions.ungroup, onSelect: () => ungroupLayers(editor) };
    if (actions["flip-horizontal"]) {
      actions["flip-horizontal"] = {
        ...actions["flip-horizontal"],
        kbd: undefined,
        onSelect: () => flipSelectedImageShapes(editor, "flipX"),
      };
    }
    if (actions["flip-vertical"]) {
      actions["flip-vertical"] = {
        ...actions["flip-vertical"],
        kbd: undefined,
        onSelect: () => flipSelectedImageShapes(editor, "flipY"),
      };
    }
    if (actions.duplicate) {
      actions.duplicate = {
        ...actions.duplicate,
        kbd: undefined,
        onSelect: () => {
          const ids = editor.getSelectedShapeIds();
          if (ids.length > 0) duplicateShapesWithOffset(editor, ids);
        },
      };
    }
    // Berryon owns ⇧L (arrow), ⌘/ (Agent panel) and ⌫ (overlay-aware delete).
    for (const id of ["toggle-lock", "toggle-dark-mode", "delete"]) {
      if (actions[id]) actions[id] = { ...actions[id], kbd: undefined };
    }
    return actions;
  },
};
