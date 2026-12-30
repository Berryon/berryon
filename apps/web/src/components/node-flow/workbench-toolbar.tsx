import {
  ChatCircleIcon,
  CursorIcon,
  FilmSlateIcon,
  HandIcon,
  type Icon,
  ImageIcon,
  TextTIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BarButton,
  CanvasToolbarNav,
  MenuRow,
  SplitSegment,
  ToolbarDivider,
} from "@/components/canvas/canvas-toolbar-parts";

export type NodeFlowPointerTool = "select" | "hand";
export type NodeFlowAddType = "text" | "image" | "video" | "audio";

const ADD_TOOLS: readonly { type: NodeFlowAddType; icon: Icon }[] = [
  { type: "text", icon: TextTIcon },
  { type: "image", icon: ImageIcon },
  { type: "video", icon: VideoCameraIcon },
  { type: "audio", icon: WaveformIcon },
];

export interface NodeFlowToolbarProps {
  tool: NodeFlowPointerTool;
  onToolChange: (tool: NodeFlowPointerTool) => void;
  commenting: boolean;
  onToggleComment: () => void;
  onAdd: (type: NodeFlowAddType) => void;
  onShotTable: () => void;
  onUpload: () => void;
  above?: ReactNode;
  disabled: boolean;
  labelled: boolean;
  stacked: boolean;
  hiddenOnPhone: boolean;
}

export function NodeFlowToolbar(props: NodeFlowToolbarProps) {
  const { t } = useTranslation(["nodeFlow", "canvas"]);
  const [pointerOpen, setPointerOpen] = useState(false);
  const pointer = (key: string) => t(`canvas:workspaceDrawers.toolbar.${key}`);
  const choose = (tool: NodeFlowPointerTool) => {
    props.onToolChange(tool);
    setPointerOpen(false);
  };
  const hand = props.tool === "hand";
  const PointerIcon = hand ? HandIcon : CursorIcon;
  const creation = (label: string, title: string, Glyph: Icon, onClick: () => void) => (
    <BarButton
      key={title}
      label={title}
      disabled={props.disabled}
      onClick={onClick}
      className={
        props.labelled
          ? "gap-1.5 px-3 text-[13px] font-medium text-foreground disabled:opacity-50"
          : "w-9 disabled:opacity-50"
      }
    >
      <Glyph className="h-[18px] w-[18px]" />
      {props.labelled ? <span className="whitespace-nowrap">{label}</span> : null}
    </BarButton>
  );
  return (
    <CanvasToolbarNav
      label={pointer("label")}
      hiddenOnPhone={props.hiddenOnPhone}
      raised={props.stacked}
      above={props.above}
    >
      <SplitSegment
        active={!props.commenting}
        open={pointerOpen}
        onOpenChange={setPointerOpen}
        chevronLabel={pointer("pointerModes")}
        menuClassName="w-[200px]"
        main={
          <BarButton
            label={pointer(hand ? "handShortcut" : "selectShortcut")}
            aria-pressed={!props.commenting}
            className="w-9"
            onClick={() => choose(hand !== props.commenting ? "select" : "hand")}
          >
            <PointerIcon className="h-[18px] w-[18px]" />
          </BarButton>
        }
        menu={
          <div role="menu" aria-label={pointer("pointerModes")}>
            <MenuRow
              icon={CursorIcon}
              label={pointer("select")}
              shortcut="V"
              active={!hand}
              onClick={() => choose("select")}
            />
            <MenuRow
              icon={HandIcon}
              label={pointer("hand")}
              shortcut="H"
              active={hand}
              onClick={() => choose("hand")}
            />
          </div>
        }
      />
      <BarButton
        label={pointer("comment")}
        active={props.commenting}
        aria-pressed={props.commenting}
        className="w-9"
        onClick={props.onToggleComment}
      >
        <ChatCircleIcon className="h-[18px] w-[18px]" />
      </BarButton>
      <ToolbarDivider />
      {ADD_TOOLS.map(({ type, icon }) =>
        creation(t(`media.${type}`), t(`workbench.add.${type}`), icon, () => props.onAdd(type)),
      )}
      {creation(t("shots.title"), t("shots.title"), FilmSlateIcon, props.onShotTable)}
      <ToolbarDivider />
      {creation(
        t("workbench.uploadShort"),
        t("workbench.upload"),
        UploadSimpleIcon,
        props.onUpload,
      )}
    </CanvasToolbarNav>
  );
}
