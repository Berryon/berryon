import {
  ArrowClockwiseIcon,
  ArrowCounterClockwiseIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CornersOutIcon,
  CursorIcon,
  DownloadSimpleIcon,
  HandIcon,
  ImageSquareIcon,
  MinusIcon,
  PencilSimpleIcon,
  PlusIcon,
  TextTIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AssetRecordType,
  atom,
  Box,
  createShapeId,
  createTLUser,
  DefaultColorStyle,
  type Editor,
  FONT_SIZES,
  getDefaultColorTheme,
  getSnapshot,
  loadSnapshot,
  RichTextSVG,
  renderPlaintextFromRichText,
  type SvgExportContext,
  TextShapeUtil,
  type TLImageShape,
  type TLTextShape,
  type TLUserPreferences,
  Tldraw,
  toRichText,
  useValue,
} from "tldraw";
import { demoCopy } from "./copy";
import "tldraw/tldraw.css";
import inter from "@/assets/fonts/inter-variable.woff2?url";
import { Actions } from "./actions";
import { download, useDraft } from "./local";

class PosterText extends TextShapeUtil {
  override toSvg(shape: TLTextShape, ctx: SvgExportContext) {
    const { autoSize, scale, textAlign, font, size, color, richText } = shape.props;
    if (!autoSize || textAlign !== "start") return super.toSvg(shape, ctx);
    const { w, h } = this.editor.getShapeGeometry(shape).bounds;
    return (
      <RichTextSVG
        fontSize={FONT_SIZES[size]}
        font={font}
        align={textAlign}
        verticalAlign="middle"
        richText={richText}
        labelColor={getDefaultColorTheme(ctx)[color].solid}
        bounds={new Box(0, 0, Math.ceil(w / scale) + FONT_SIZES[size], h / scale)}
        padding={0}
        showTextOutline={false}
      />
    );
  }
}
const shapeUtils = [PosterText];
type Snapshot = ReturnType<typeof getSnapshot>["document"];
const fonts = Object.fromEntries(
  ["sans", "draw", "mono", "serif"].flatMap((font) =>
    ["", "_bold", "_italic", "_italic_bold"].map((suffix) => [`tldraw_${font}${suffix}`, inter]),
  ),
);
const fallback = "data:application/json,%7B%7D";
const assets = { fonts, translations: { en: fallback, "zh-cn": fallback } };
const poster = new Box(0, 0, 1600, 1000);
function fit(editor: Editor) {
  editor.updateViewportScreenBounds(editor.getContainer());
  editor.zoomToBounds(poster, {
    inset: Math.min(84, editor.getViewportScreenBounds().w * 0.1),
    targetZoom: 1,
  });
}
function seed(editor: Editor) {
  const assetId = AssetRecordType.createId();
  editor.createAssets([
    {
      id: assetId,
      type: "image",
      typeName: "asset",
      props: {
        name: "Orbit",
        src: new URL("/playground/orbit.webp", location.origin).href,
        w: 1600,
        h: 1000,
        mimeType: "image/webp",
        isAnimated: false,
      },
      meta: {},
    },
  ]);
  editor.createShape<TLImageShape>({
    type: "image",
    x: 0,
    y: 0,
    props: { assetId, w: 1600, h: 1000 },
  });
  for (const [text, x, y, scale] of [
    ["BERRYON    /    FILMS", 80, 66, 1],
    ["Orbit", 65, 130, 8.7],
    ["A JOURNEY BEYOND", 82, 400, 1.25],
    ["OUTER WORLDS     —     01", 80, 901, 1],
    ["2026", 1430, 901, 1],
  ] as const) {
    editor.createShape<TLTextShape>({
      type: "text",
      x,
      y,
      props: { richText: toRichText(text), scale, font: "sans", color: "white", size: "m" },
    });
  }
  editor.selectNone();
  editor.clearHistory();
  fit(editor);
}

export default function Design({ zh }: { zh: boolean }) {
  const copy = demoCopy(zh);
  const { draft, save, temporary, saving } = useDraft<Snapshot>("design");
  const [editor, setEditor] = useState<Editor>();
  const [busy, setBusy] = useState(false);
  const [user] = useState(() => {
    const prefs = atom<TLUserPreferences>("demo", {
      id: "guest",
      locale: zh ? "zh-cn" : "en",
      colorScheme: "light",
      isSnapMode: true,
    });
    return createTLUser({
      userPreferences: prefs,
      setUserPreferences: (value) => prefs.set(value),
    });
  });
  const file = useRef<HTMLInputElement>(null);
  const mount = useCallback(
    (ed: Editor) => {
      if (!draft) return;
      if (draft.value) {
        try {
          loadSnapshot(ed.store, { document: draft.value });
          fit(ed);
        } catch {
          seed(ed);
        }
      } else seed(ed);
      setEditor(ed);
      const resize = () =>
        requestAnimationFrame(() => {
          if (!ed.isDisposed) fit(ed);
        });
      window.addEventListener("resize", resize);
      const listen = ed.store.listen(
        () => {
          void save(getSnapshot(ed.store).document);
        },
        { scope: "document" },
      );
      return () => {
        window.removeEventListener("resize", resize);
        listen();
      };
    },
    [draft, save],
  );
  const tool = useValue("tool", () => editor?.getCurrentToolId(), [editor]);
  const state = useValue(
    "selection",
    () =>
      editor && {
        selection: editor.getSelectedShapeIds(),
        selected: editor.getOnlySelectedShape(),
        undo: editor.getCanUndo(),
        redo: editor.getCanRedo(),
        origin: editor.pageToViewport(poster.point),
        scale: editor.getZoomLevel(),
        zoom: Math.round(editor.getZoomLevel() * 100),
      },
    [editor],
  );
  const selected = state?.selected;
  const text = selected?.type === "text" ? (selected as TLTextShape) : undefined;
  const tools = [
    ["select", CursorIcon, copy.select],
    ["hand", HandIcon, copy.pan],
    ["draw", PencilSimpleIcon, copy.draw],
  ] as const;
  function addText() {
    if (!editor) return;
    const id = createShapeId();
    const center = editor.getViewportPageBounds().center;
    editor.markHistoryStoppingPoint();
    editor.createShape<TLTextShape>({
      id,
      type: "text",
      x: center.x - 90,
      y: center.y - 36,
      props: {
        font: "sans",
        size: "l",
        scale: 2,
        color: "white",
        richText: toRichText(copy.newText),
      },
    });
    editor.setCurrentTool("select").select(id);
  }
  async function exportPng() {
    if (!editor || busy) return;
    setBusy(true);
    try {
      const ids = Array.from(editor.getCurrentPageShapeIds());
      const { blob } = await editor.toImage(ids, {
        bounds: poster,
        format: "png",
        padding: 0,
        background: false,
        pixelRatio: 1,
        scale: 1,
        darkMode: false,
      });
      download(blob, "Berryon-Orbit.png");
    } catch {
      toast.error(copy.pngError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="demo-bar">
        <div>
          <strong>{copy.poster}</strong>
          <small>1600 × 1000</small>
        </div>
        <Actions
          zh={zh}
          temporary={temporary}
          saving={saving}
          disabled={busy || !editor}
          reset={() => {
            if (!editor) return;
            editor.complete().setCurrentTool("select");
            editor.deleteShapes([...editor.getCurrentPageShapeIds()]);
            editor.deleteAssets(editor.getAssets().map((a) => a.id));
            seed(editor);
            void save(getSnapshot(editor.store).document);
          }}
        >
          <button
            type="button"
            className="demo-primary"
            disabled={!editor || busy}
            onClick={exportPng}
          >
            <DownloadSimpleIcon />
            {busy ? "…" : copy.exportPng}
          </button>
        </Actions>
      </div>
      <div className="demo-studio">
        <div className="demo-board">
          {state && (
            <div
              className="demo-bounds"
              style={{
                left: state.origin.x,
                top: state.origin.y,
                width: poster.w * state.scale,
                height: poster.h * state.scale,
              }}
            />
          )}
          {draft && (
            <Tldraw shapeUtils={shapeUtils} hideUi user={user} assetUrls={assets} onMount={mount} />
          )}
        </div>
        {editor && state && (
          <>
            <div className="demo-rail">
              {tools.map(([id, Icon, label]) => (
                <button
                  key={id}
                  type="button"
                  className="demo-tool"
                  title={label}
                  aria-label={label}
                  aria-pressed={id === tool}
                  onClick={() => editor.setCurrentTool(id)}
                >
                  <Icon />
                </button>
              ))}
              <button
                type="button"
                className="demo-tool"
                title={copy.addText}
                aria-label={copy.addText}
                onClick={addText}
              >
                <TextTIcon />
              </button>
              <button
                type="button"
                className="demo-tool"
                title={copy.addImage}
                aria-label={copy.addImage}
                onClick={() => file.current?.click()}
              >
                <ImageSquareIcon />
              </button>
              <input
                hidden
                ref={file}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={async (e) => {
                  const image = e.target.files?.[0];
                  e.target.value = "";
                  if (!image) return;
                  try {
                    await editor.putExternalContent({
                      type: "files",
                      files: [image],
                      point: editor.getViewportPageBounds().center,
                    });
                  } catch {
                    toast.error(copy.imageError);
                  }
                }}
              />
              <button
                type="button"
                className="demo-tool"
                disabled={!state.undo}
                title={copy.undo}
                aria-label={copy.undo}
                onClick={() => editor.undo()}
              >
                <ArrowCounterClockwiseIcon />
              </button>
              <button
                type="button"
                className="demo-tool"
                disabled={!state.redo}
                title={copy.redo}
                aria-label={copy.redo}
                onClick={() => editor.redo()}
              >
                <ArrowClockwiseIcon />
              </button>
            </div>
            <div className="demo-zoom">
              <button
                type="button"
                className="demo-tool"
                aria-label={copy.zoomOut}
                onClick={() => editor.zoomOut()}
              >
                <MinusIcon />
              </button>
              <span>{state.zoom}%</span>
              <button
                type="button"
                className="demo-tool"
                aria-label={copy.zoomIn}
                onClick={() => editor.zoomIn()}
              >
                <PlusIcon />
              </button>
              <button
                type="button"
                className="demo-tool"
                aria-label={copy.fitPoster}
                onClick={() => fit(editor)}
              >
                <CornersOutIcon />
              </button>
            </div>
            <div className="demo-inspect">
              {state.selection.length ? (
                <>
                  {text && (
                    <>
                      <input
                        aria-label={copy.posterText}
                        value={renderPlaintextFromRichText(editor, text.props.richText)}
                        onChange={(e) =>
                          editor.updateShape<TLTextShape>({
                            id: text.id,
                            type: "text",
                            props: { richText: toRichText(e.target.value) },
                          })
                        }
                      />
                      {(["white", "black", "orange", "light-blue"] as const).map((color, i) => (
                        <button
                          type="button"
                          key={color}
                          className="demo-swatch"
                          aria-label={copy.swatches[i]}
                          style={{ background: ["white", "#222", "#fa8526", "#79cef1"][i] }}
                          onClick={() => editor.setStyleForSelectedShapes(DefaultColorStyle, color)}
                        />
                      ))}
                    </>
                  )}
                  <button
                    type="button"
                    className="demo-tool"
                    aria-label={copy.front}
                    onClick={() => editor.bringToFront(state.selection)}
                  >
                    <ArrowUpIcon />
                  </button>
                  <button
                    type="button"
                    className="demo-tool"
                    aria-label={copy.back}
                    onClick={() => editor.sendToBack(state.selection)}
                  >
                    <ArrowDownIcon />
                  </button>
                  <button
                    type="button"
                    className="demo-tool"
                    aria-label={copy.delete}
                    onClick={() => editor.deleteShapes(state.selection)}
                  >
                    <TrashIcon />
                  </button>
                </>
              ) : (
                <span>{copy.designHelp}</span>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}
