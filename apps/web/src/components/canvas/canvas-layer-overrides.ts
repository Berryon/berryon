import type { TLUiOverrides } from "tldraw";
import { i18n } from "@/i18n";
import {
  activateCanvasTextTool,
  groupLayers,
  reorderLayers,
  ungroupLayers,
} from "@/lib/canvas-layer-actions";

export const canvasLayerOverrides: TLUiOverrides = {
  tools(editor, tools) {
    tools.text = { ...tools.text, onSelect: () => activateCanvasTextTool(editor) };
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
    return actions;
  },
};
