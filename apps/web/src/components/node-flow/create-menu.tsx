import * as Menu from "@radix-ui/react-dropdown-menu";
import {
  Fragment,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { getPortMenuItems, type NodeFlowMenuNodeType } from "./create-menu-items";
import { getCreateMenuPosition } from "./create-menu-position";
import { FlowIcon, type FlowIconName } from "./reference-icons";
import "./workbench.css";
import "./create-menu.css";

export type { NodeFlowMenuNodeType } from "./create-menu-items";

function RailMenuPanel({ children }: { children: ReactNode }) {
  return (
    <div className="nf-menu-rail-panel">
      <div className="nf-menu-glow" aria-hidden="true">
        <span
          style={{
            top: "55%",
            left: "83%",
            width: "28%",
            height: "45%",
            background: "#0093ff",
          }}
        />
        <span
          style={{
            top: "95%",
            left: "40%",
            width: "58%",
            height: "25%",
            background: "#0093ff",
          }}
        />
        <span
          style={{
            top: "80%",
            left: "75%",
            width: "29%",
            height: "35%",
            background: "#f15b0e",
          }}
        />
        <span
          style={{
            top: "-10%",
            left: "-4%",
            width: "20%",
            height: "23%",
            background: "#f15b0e",
          }}
        />
      </div>
      <div className="nf-menu-rail-content">{children}</div>
    </div>
  );
}

export interface NodeFlowAddMenuProps {
  point: { x: number; y: number };
  variant: "rail" | "canvas" | "output" | "input";
  contextNodeType?: NodeFlowMenuNodeType;
  open?: boolean;
  recoverOnHover?: boolean;
  onExitComplete?: () => void;
  onClose: () => void;
  onCreate: (type: NodeFlowMenuNodeType) => void;
  onUpload: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

type AddMenuLocation = Pick<NodeFlowAddMenuProps, "point"> & {
  variant?: NodeFlowAddMenuProps["variant"];
};

/** Keep the last anchor mounted so Radix Presence can finish the rail exit animation. */
export function NodeFlowAddMenuPresence({
  menu,
  ...props
}: Omit<NodeFlowAddMenuProps, "point" | "variant" | "open"> & {
  menu: AddMenuLocation | null;
}) {
  const [lastMenu, setLastMenu] = useState(menu);
  if (menu && menu !== lastMenu) setLastMenu(menu);
  const location = menu ?? lastMenu;
  if (!location) return null;
  return (
    <NodeFlowAddMenu
      {...props}
      point={location.point}
      variant={location.variant ?? "canvas"}
      open={!!menu}
    />
  );
}

export function NodeFlowAddMenu({
  point,
  variant,
  contextNodeType,
  open = true,
  recoverOnHover = false,
  onExitComplete,
  onClose,
  onCreate,
  onUpload,
  onMouseEnter,
  onMouseLeave,
}: NodeFlowAddMenuProps) {
  const { t } = useTranslation("nodeFlow");
  let portRows: ReturnType<typeof getPortMenuItems> | undefined;
  if (variant === "input" || variant === "output") {
    portRows = getPortMenuItems(contextNodeType ?? "image", variant);
  }
  const firstRow = useRef<HTMLDivElement>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const exitState = useRef({ open, variant, onExitComplete });
  exitState.current = { open, variant, onExitComplete };
  const captureContent = useCallback((element: HTMLDivElement | null) => {
    setContent(element);
    if (!element && !exitState.current.open && exitState.current.variant === "rail")
      exitState.current.onExitComplete?.();
  }, []);
  const [canvasPosition, setCanvasPosition] = useState<ReturnType<typeof getCreateMenuPosition>>();
  useLayoutEffect(() => {
    if (!open || variant === "rail" || !content) return;
    const element = content;
    const updatePosition = () => {
      const next = getCreateMenuPosition({ x: point.x, y: point.y }, element, {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      setCanvasPosition((current) =>
        current?.x === next.x &&
        current.y === next.y &&
        current.transformOrigin === next.transformOrigin
          ? current
          : next,
      );
    };
    updatePosition();
    const observer = new ResizeObserver(updatePosition);
    observer.observe(element);
    window.addEventListener("resize", updatePosition);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updatePosition);
    };
  }, [content, open, variant, point.x, point.y]);
  const ready = variant === "rail" || !!canvasPosition;
  // biome-ignore lint/correctness/useExhaustiveDependencies: Focus the new first row when the menu context changes.
  useEffect(() => {
    if (content && open && ready) firstRow.current?.focus();
  }, [content, open, ready, variant, portRows]);
  const row = (
    key: string,
    icon: FlowIconName,
    action?: () => void,
    extra?: "beta" | "arrow",
    descriptionKey = `${key}Description`,
    first = key === "text",
  ) => (
    <Menu.Item
      key={key}
      ref={first ? firstRow : undefined}
      className="nf-menu-create-row"
      data-muted={(key === "threeD" && (variant === "rail" || variant === "canvas")) || undefined}
      aria-disabled={!action}
      title={
        (key === "threeD" || key === "scene") && (variant === "rail" || variant === "canvas")
          ? t("menu.threeDUnavailable")
          : undefined
      }
      onSelect={(event) => {
        if (!open || !action) return event.preventDefault();
        action();
        onClose();
      }}
    >
      <span className="nf-menu-icon">
        <FlowIcon name={icon} />
        {(key === "threeD" || key === "scene") && (variant === "rail" || variant === "canvas") && (
          <span className="nf-menu-dot" />
        )}
      </span>
      <span className="nf-menu-copy">
        <span className="nf-menu-title">
          {t(`menu.${key}`)}
          {extra === "beta" && <span className="nf-menu-beta">{t("menu.beta")}</span>}
        </span>
        <span className="nf-menu-description">{t(`menu.${descriptionKey}`)}</span>
      </span>
      {extra === "arrow" && <FlowIcon className="nf-menu-chevron" name="submenu-chevron" />}
    </Menu.Item>
  );
  const nodeRows: NodeFlowMenuNodeType[] = ["text", "image", "video", "audio"];
  let heading = "addNodes";
  if (variant === "output") heading = "referenceGenerate";
  if (variant === "input") heading = "addContext";
  const Panel = variant === "rail" ? RailMenuPanel : Fragment;
  return (
    <Menu.Root
      open={open}
      modal={false}
      onOpenChange={(nextOpen) => {
        if ((open || recoverOnHover) && !nextOpen) onClose();
      }}
    >
      <Menu.Trigger
        key={
          variant !== "rail" && canvasPosition
            ? `${canvasPosition.x}:${canvasPosition.y}`
            : undefined
        }
        className="nf-menu-point"
        disabled={!open}
        style={{
          left: variant !== "rail" ? (canvasPosition?.x ?? point.x) : point.x,
          top: variant !== "rail" ? (canvasPosition?.y ?? point.y) : point.y,
        }}
        aria-label={t("addNode")}
      />
      <Menu.Content
        ref={captureContent}
        className="nf-menu nf-menu-create nodrag nowheel"
        data-variant={variant}
        data-restorable={(!open && recoverOnHover) || undefined}
        inert={(!open && !recoverOnHover) || undefined}
        data-positioned={(variant !== "rail" && !!canvasPosition) || undefined}
        style={
          variant !== "rail"
            ? {
                visibility: canvasPosition ? "visible" : "hidden",
                transformOrigin: canvasPosition?.transformOrigin,
              }
            : undefined
        }
        side={variant === "rail" ? "right" : "bottom"}
        avoidCollisions={variant === "rail"}
        align="start"
        sideOffset={0}
        collisionPadding={variant === "rail" ? 0 : 8}
        onMouseEnter={(open || recoverOnHover) && variant === "rail" ? onMouseEnter : undefined}
        onMouseLeave={open && variant === "rail" ? onMouseLeave : undefined}
        onInteractOutside={(event) => {
          const target = event.detail.originalEvent.target;
          if (
            variant === "rail" &&
            target instanceof Element &&
            target.closest(".nf-workbench-add")
          )
            event.preventDefault();
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <Panel>
          <Menu.Label className="nf-menu-heading">{t(`menu.${heading}`)}</Menu.Label>
          <Menu.Group className="nf-menu-group">
            {portRows
              ? portRows.map((item, index) => {
                  const action = item.action;
                  return row(
                    item.title,
                    item.icon,
                    action.kind === "create" ? () => onCreate(action.nodeType) : undefined,
                    undefined,
                    item.description,
                    index === 0,
                  );
                })
              : nodeRows.map((type) => row(type, `node-${type}`, () => onCreate(type)))}
            {!portRows && row("threeD", "node-3d")}
          </Menu.Group>
          {(variant === "rail" || variant === "canvas") && (
            <>
              <Menu.Label className="nf-menu-heading">{t("menu.tools")}</Menu.Label>
              <Menu.Group className="nf-menu-group">
                {row("timeline", "timeline", undefined, "beta")}
                {row("scene", "scene-3d", undefined, "arrow")}
                {variant === "rail" && row("imageEditor", "image-editor")}
              </Menu.Group>
              <Menu.Label className="nf-menu-heading">{t("menu.resources")}</Menu.Label>
              <Menu.Group className="nf-menu-group">{row("upload", "upload", onUpload)}</Menu.Group>
            </>
          )}
        </Panel>
      </Menu.Content>
    </Menu.Root>
  );
}
