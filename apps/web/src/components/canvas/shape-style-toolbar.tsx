import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  DefaultColorStyle,
  DefaultDashStyle,
  DefaultFillStyle,
  type TLDefaultColorStyle,
  type TLDefaultColorThemeColor,
  type TLDefaultDashStyle,
  type TLDefaultFillStyle,
  getDefaultColorTheme,
  useEditor,
  useValue,
} from "tldraw";
import {
  ColorSwatch,
  DashPreview,
  FillPreview,
  OpacityPreview,
  ShapeStyleTriggerButton,
  StyleOptionButton,
  TooltipWrap,
} from "./shape-style-toolbar-primitives";

type ShapeStyleControl = "color" | "fill" | "dash" | "opacity";
type ShapeStyleFamily = "geo" | "line" | "arrow";
type ColorStyleValue = TLDefaultColorStyle;
type FillStyleValue = TLDefaultFillStyle;
type DashStyleValue = TLDefaultDashStyle;

const SHAPE_STYLE_CONTROLS = {
  geo: ["color", "fill", "dash", "opacity"],
  line: ["color", "dash", "opacity"],
  arrow: ["color", "dash", "opacity"],
} as const satisfies Record<ShapeStyleFamily, readonly ShapeStyleControl[]>;

const COLOR_OPTIONS: ColorStyleValue[] = [
  "black",
  "grey",
  "light-violet",
  "violet",
  "blue",
  "light-blue",
  "yellow",
  "orange",
  "green",
  "light-green",
  "light-red",
  "red",
];
const FILL_OPTIONS: FillStyleValue[] = ["none", "semi", "solid", "pattern"];
const DASH_OPTIONS: DashStyleValue[] = ["draw", "dashed", "dotted", "solid"];
const OPACITY_OPTIONS = [1, 0.75, 0.5, 0.25, 0.1] as const;

function getShapeControlLabelKey(control: ShapeStyleControl) {
  switch (control) {
    case "color":
      return "shapeStyleToolbar.controls.color";
    case "fill":
      return "shapeStyleToolbar.controls.fill";
    case "dash":
      return "shapeStyleToolbar.controls.dash";
    case "opacity":
      return "shapeStyleToolbar.controls.opacity";
  }
}

function getSharedValue<T extends string>(
  value: { type: "shared"; value: T } | { type: "mixed" } | undefined,
  fallback: T,
) {
  return value?.type === "shared" ? value.value : fallback;
}

function getOpacityButtonLabel(opacity: number) {
  return `${Math.round(opacity * 100)}%`;
}

function isControlOpen(openControl: ShapeStyleControl | null, control: ShapeStyleControl) {
  return openControl === control;
}

function ShapeStyleColorControl({
  colorTheme,
  currentColor,
  openControl,
  setOpenControl,
  activeColorTheme,
  t,
  onChange,
}: {
  colorTheme: ReturnType<typeof getDefaultColorTheme>;
  currentColor: ColorStyleValue;
  openControl: ShapeStyleControl | null;
  setOpenControl: (value: ShapeStyleControl | null) => void;
  activeColorTheme: TLDefaultColorThemeColor;
  t: ReturnType<typeof useTranslation<"canvas">>["t"];
  onChange: (color: ColorStyleValue) => void;
}) {
  return (
    <Popover
      open={isControlOpen(openControl, "color")}
      onOpenChange={(open) => setOpenControl(open ? "color" : null)}
    >
      <TooltipWrap content={t(getShapeControlLabelKey("color"))}>
        <PopoverTrigger asChild>
          <ShapeStyleTriggerButton
            active={isControlOpen(openControl, "color")}
            ariaLabel={t(getShapeControlLabelKey("color"))}
          >
            <ColorSwatch
              color={activeColorTheme.solid}
              selected={false}
              label={t(getShapeControlLabelKey("color"))}
              compact
            />
          </ShapeStyleTriggerButton>
        </PopoverTrigger>
      </TooltipWrap>
      <PopoverContent
        className="w-auto rounded-[16px] border border-border/80 bg-popover/95 p-2 backdrop-blur-md"
        side="top"
        sideOffset={10}
        onWheel={(e) => {
          if (Math.abs(e.deltaX) > 0) e.preventDefault();
          e.stopPropagation();
        }}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="grid grid-cols-4 gap-1.5">
          {COLOR_OPTIONS.map((color) => (
            <TooltipWrap key={color} content={t(`shapeStyleToolbar.colors.${color}`)}>
              <ColorSwatch
                color={(colorTheme[color] as TLDefaultColorThemeColor).solid}
                selected={currentColor === color}
                onClick={() => onChange(color)}
                label={t(`shapeStyleToolbar.colors.${color}`)}
              />
            </TooltipWrap>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ShapeStyleFillControl({
  currentFill,
  openControl,
  setOpenControl,
  activeColorTheme,
  t,
  onChange,
}: {
  currentFill: FillStyleValue;
  openControl: ShapeStyleControl | null;
  setOpenControl: (value: ShapeStyleControl | null) => void;
  activeColorTheme: TLDefaultColorThemeColor;
  t: ReturnType<typeof useTranslation<"canvas">>["t"];
  onChange: (fill: FillStyleValue) => void;
}) {
  return (
    <Popover
      open={isControlOpen(openControl, "fill")}
      onOpenChange={(open) => setOpenControl(open ? "fill" : null)}
    >
      <TooltipWrap content={t(getShapeControlLabelKey("fill"))}>
        <PopoverTrigger asChild>
          <ShapeStyleTriggerButton
            active={isControlOpen(openControl, "fill")}
            ariaLabel={t(getShapeControlLabelKey("fill"))}
          >
            <FillPreview fill={currentFill} color={activeColorTheme} compact />
          </ShapeStyleTriggerButton>
        </PopoverTrigger>
      </TooltipWrap>
      <PopoverContent
        className="w-auto rounded-[16px] border border-border/80 bg-popover/95 p-2 backdrop-blur-md"
        side="top"
        sideOffset={10}
        onWheel={(e) => {
          if (Math.abs(e.deltaX) > 0) e.preventDefault();
          e.stopPropagation();
        }}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex items-center gap-1.5">
          {FILL_OPTIONS.map((fill) => (
            <TooltipWrap key={fill} content={t(`shapeStyleToolbar.fillOptions.${fill}`)}>
              <StyleOptionButton
                active={currentFill === fill}
                title={t(`shapeStyleToolbar.fillOptions.${fill}`)}
                onClick={() => onChange(fill)}
              >
                <FillPreview fill={fill} color={activeColorTheme} />
              </StyleOptionButton>
            </TooltipWrap>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ShapeStyleDashControl({
  currentDash,
  openControl,
  setOpenControl,
  activeColorTheme,
  t,
  onChange,
}: {
  currentDash: DashStyleValue;
  openControl: ShapeStyleControl | null;
  setOpenControl: (value: ShapeStyleControl | null) => void;
  activeColorTheme: TLDefaultColorThemeColor;
  t: ReturnType<typeof useTranslation<"canvas">>["t"];
  onChange: (dash: DashStyleValue) => void;
}) {
  return (
    <Popover
      open={isControlOpen(openControl, "dash")}
      onOpenChange={(open) => setOpenControl(open ? "dash" : null)}
    >
      <TooltipWrap content={t(getShapeControlLabelKey("dash"))}>
        <PopoverTrigger asChild>
          <ShapeStyleTriggerButton
            active={isControlOpen(openControl, "dash")}
            ariaLabel={t(getShapeControlLabelKey("dash"))}
          >
            <DashPreview dash={currentDash} stroke={activeColorTheme.solid} />
          </ShapeStyleTriggerButton>
        </PopoverTrigger>
      </TooltipWrap>
      <PopoverContent
        className="w-auto rounded-[16px] border border-border/80 bg-popover/95 p-2 backdrop-blur-md"
        side="top"
        sideOffset={10}
        onWheel={(e) => {
          if (Math.abs(e.deltaX) > 0) e.preventDefault();
          e.stopPropagation();
        }}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex items-center gap-1.5">
          {DASH_OPTIONS.map((dash) => (
            <TooltipWrap key={dash} content={t(`shapeStyleToolbar.dashOptions.${dash}`)}>
              <StyleOptionButton
                active={currentDash === dash}
                title={t(`shapeStyleToolbar.dashOptions.${dash}`)}
                onClick={() => onChange(dash)}
              >
                <DashPreview dash={dash} stroke={activeColorTheme.solid} />
              </StyleOptionButton>
            </TooltipWrap>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function ShapeStyleOpacityControl({
  currentOpacity,
  openControl,
  setOpenControl,
  activeColorTheme,
  t,
  onChange,
}: {
  currentOpacity: number;
  openControl: ShapeStyleControl | null;
  setOpenControl: (value: ShapeStyleControl | null) => void;
  activeColorTheme: TLDefaultColorThemeColor;
  t: ReturnType<typeof useTranslation<"canvas">>["t"];
  onChange: (opacity: number) => void;
}) {
  return (
    <Popover
      open={isControlOpen(openControl, "opacity")}
      onOpenChange={(open) => setOpenControl(open ? "opacity" : null)}
    >
      <TooltipWrap content={t(getShapeControlLabelKey("opacity"))}>
        <PopoverTrigger asChild>
          <ShapeStyleTriggerButton
            active={isControlOpen(openControl, "opacity")}
            ariaLabel={t(getShapeControlLabelKey("opacity"))}
          >
            <span className="flex items-center gap-2">
              <OpacityPreview opacity={currentOpacity} color={activeColorTheme.solid} compact />
              <span className="min-w-[2.25rem] text-center text-[11px] font-semibold tracking-[0.06em]">
                {getOpacityButtonLabel(currentOpacity)}
              </span>
            </span>
          </ShapeStyleTriggerButton>
        </PopoverTrigger>
      </TooltipWrap>
      <PopoverContent
        className="w-auto rounded-[16px] border border-border/80 bg-popover/95 p-2 backdrop-blur-md"
        side="top"
        sideOffset={10}
        onWheel={(e) => {
          if (Math.abs(e.deltaX) > 0) e.preventDefault();
          e.stopPropagation();
        }}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="flex items-center gap-1.5">
          {OPACITY_OPTIONS.map((opacity) => (
            <TooltipWrap
              key={opacity}
              content={t("shapeStyleToolbar.opacityValue", {
                value: Math.round(opacity * 100),
              })}
            >
              <StyleOptionButton
                active={currentOpacity === opacity}
                title={t("shapeStyleToolbar.opacityValue", {
                  value: Math.round(opacity * 100),
                })}
                onClick={() => onChange(opacity)}
              >
                <span className="flex items-center gap-2 px-1">
                  <OpacityPreview opacity={opacity} color={activeColorTheme.solid} />
                  <span className="min-w-[2.25rem] text-center text-[11px] font-semibold tracking-[0.06em]">
                    {getOpacityButtonLabel(opacity)}
                  </span>
                </span>
              </StyleOptionButton>
            </TooltipWrap>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ShapeStyleToolbar() {
  const editor = useEditor();
  const { t } = useTranslation("canvas");
  const [openControl, setOpenControl] = useState<ShapeStyleControl | null>(null);

  const isDarkMode = useValue("shape style dark mode", () => editor.user.getIsDarkMode(), [editor]);
  const sharedStyles = useValue("shape shared styles", () => editor.getSharedStyles(), [editor]);
  const sharedOpacity = useValue("shape shared opacity", () => editor.getSharedOpacity(), [editor]);
  const selectionState = useValue(
    "shape style selection",
    () => {
      const selectedShapes = editor.getSelectedShapes();
      if (selectedShapes.length !== 1) return null;

      const shape = selectedShapes[0];
      if (shape.type !== "geo" && shape.type !== "line" && shape.type !== "arrow") return null;
      if (editor.inputs.isDragging) return null;
      if (editor.getEditingShapeId() !== null) return null;
      if (editor.isIn("select.brushing") || editor.isIn("select.resizing")) return null;
      if (editor.isIn("select.editing_shape") || editor.isIn("select.pointing_shape")) return null;

      const bounds = editor.getShapePageBounds(shape.id);
      if (!bounds) return null;

      const screenPoint = editor.pageToScreen({ x: bounds.x + bounds.w / 2, y: bounds.y });
      return { family: shape.type as ShapeStyleFamily, x: screenPoint.x, y: screenPoint.y - 60 };
    },
    [editor],
  );

  useEffect(() => {
    if (!selectionState) {
      setOpenControl(null);
      return;
    }

    const shapeControls = SHAPE_STYLE_CONTROLS[
      selectionState.family
    ] as readonly ShapeStyleControl[];
    if (openControl && !shapeControls.includes(openControl)) {
      setOpenControl(null);
    }
  }, [selectionState, openControl]);

  const currentColor = getSharedValue(
    sharedStyles.get(DefaultColorStyle) as { type: "shared"; value: ColorStyleValue } | undefined,
    "black",
  );
  const currentFill = getSharedValue(
    sharedStyles.get(DefaultFillStyle) as { type: "shared"; value: FillStyleValue } | undefined,
    "none",
  );
  const currentDash = getSharedValue(
    sharedStyles.get(DefaultDashStyle) as { type: "shared"; value: DashStyleValue } | undefined,
    "solid",
  );
  const currentOpacity = sharedOpacity.type === "shared" ? sharedOpacity.value : 1;

  const colorTheme = useMemo(() => getDefaultColorTheme({ isDarkMode }), [isDarkMode]);
  const availableControls: readonly ShapeStyleControl[] = selectionState
    ? SHAPE_STYLE_CONTROLS[selectionState.family]
    : [];
  const activeColorTheme = colorTheme[currentColor] as TLDefaultColorThemeColor;

  if (!selectionState) return null;

  return (
    <TooltipProvider delayDuration={120}>
      <div
        className="pointer-events-auto fixed z-50 flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border/80 bg-popover/[0.78] px-2 py-2 backdrop-blur-md shadow-[0_18px_48px_rgba(0,0,0,0.28)]"
        style={{
          left: selectionState.x,
          top: selectionState.y,
          transform: "translateX(-50%)",
        }}
        onWheel={(e) => {
          if (Math.abs(e.deltaX) > 0) e.preventDefault();
          e.stopPropagation();
        }}
      >
        {availableControls.includes("color") ? (
          <ShapeStyleColorControl
            colorTheme={colorTheme}
            currentColor={currentColor}
            openControl={openControl}
            setOpenControl={setOpenControl}
            activeColorTheme={activeColorTheme}
            t={t}
            onChange={(nextColor) => {
              editor.setStyleForSelectedShapes(DefaultColorStyle, nextColor);
              setOpenControl(null);
            }}
          />
        ) : null}

        {availableControls.includes("fill") ? (
          <ShapeStyleFillControl
            currentFill={currentFill}
            openControl={openControl}
            setOpenControl={setOpenControl}
            activeColorTheme={activeColorTheme}
            t={t}
            onChange={(nextFill) => {
              editor.setStyleForSelectedShapes(DefaultFillStyle, nextFill);
              setOpenControl(null);
            }}
          />
        ) : null}

        {availableControls.includes("dash") ? (
          <ShapeStyleDashControl
            currentDash={currentDash}
            openControl={openControl}
            setOpenControl={setOpenControl}
            activeColorTheme={activeColorTheme}
            t={t}
            onChange={(nextDash) => {
              editor.setStyleForSelectedShapes(DefaultDashStyle, nextDash);
              setOpenControl(null);
            }}
          />
        ) : null}

        {availableControls.includes("opacity") ? (
          <ShapeStyleOpacityControl
            currentOpacity={currentOpacity}
            openControl={openControl}
            setOpenControl={setOpenControl}
            activeColorTheme={activeColorTheme}
            t={t}
            onChange={(nextOpacity) => {
              editor.setOpacityForSelectedShapes(nextOpacity);
              setOpenControl(null);
            }}
          />
        ) : null}
      </div>
    </TooltipProvider>
  );
}
