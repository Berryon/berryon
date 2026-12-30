import {
  FilmSlateIcon,
  ImageIcon,
  TextTIcon,
  UploadSimpleIcon,
  VideoCameraIcon,
  WaveformIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getPortMenuItems, type NodeFlowMenuNodeType } from "./create-menu-items";

export type { NodeFlowMenuNodeType } from "./create-menu-items";

export interface NodeFlowAddMenuProps {
  point: { x: number; y: number };
  variant: "canvas" | "output" | "input";
  contextNodeType?: NodeFlowMenuNodeType;
  open?: boolean;
  onClose: () => void;
  onCreate: (type: NodeFlowMenuNodeType) => void;
  onShotTable?: () => void;
  onUpload: () => void;
}

type AddMenuLocation = Pick<NodeFlowAddMenuProps, "point"> & {
  variant?: NodeFlowAddMenuProps["variant"];
};

export function NodeFlowAddMenuPresence({
  menu,
  ...props
}: Omit<NodeFlowAddMenuProps, "point" | "variant" | "open"> & { menu: AddMenuLocation | null }) {
  return menu ? (
    <NodeFlowAddMenu {...props} point={menu.point} variant={menu.variant ?? "canvas"} />
  ) : null;
}
const icons = { text: TextTIcon, image: ImageIcon, video: VideoCameraIcon, audio: WaveformIcon };
export function NodeFlowAddMenu({
  point,
  variant,
  contextNodeType,
  open = true,
  onClose,
  onCreate,
  onShotTable,
  onUpload,
}: NodeFlowAddMenuProps) {
  const { t } = useTranslation("nodeFlow");
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const port = variant === "input" || variant === "output";
  const rows = port
    ? getPortMenuItems(contextNodeType ?? "image", variant)
    : (Object.keys(icons) as NodeFlowMenuNodeType[]).map((nodeType) => ({
        nodeType,
        title: nodeType,
      }));
  return (
    <DropdownMenu
      open={open}
      modal={false}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DropdownMenuTrigger
        ref={setTrigger}
        tabIndex={-1}
        className="pointer-events-none fixed size-0 opacity-0"
        style={{ left: point.x, top: point.y }}
        aria-label={t("addNode")}
      />
      <DropdownMenuContent
        align="start"
        sideOffset={0}
        collisionBoundary={trigger?.closest(".node-flow-canvas")}
        collisionPadding={10}
        style={{ zIndex: 300 }}
        data-variant={variant}
        className="nodrag nopan nowheel max-h-[var(--radix-dropdown-menu-content-available-height)] w-52 overflow-y-auto motion-reduce:animate-none!"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        {port && (
          <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">
            {t(variant === "input" ? "menu.addContext" : "menu.referenceGenerate")}
          </DropdownMenuLabel>
        )}
        {rows.map(({ nodeType, title }) => {
          const Icon = icons[nodeType];
          return (
            <DropdownMenuItem
              key={nodeType}
              className="text-[13px]"
              onSelect={() => onCreate(nodeType)}
            >
              <Icon />
              {t(`menu.${title}`)}
            </DropdownMenuItem>
          );
        })}
        {!port && (
          <>
            {onShotTable && (
              <DropdownMenuItem className="text-[13px]" onSelect={onShotTable}>
                <FilmSlateIcon />
                {t("shots.title")}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-[13px]" onSelect={onUpload}>
              <UploadSimpleIcon />
              {t("menu.upload")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
