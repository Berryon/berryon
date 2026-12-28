import type { NodeFlowNode, SharedFlow, SharedFlowNode } from "@repo/shared";
import {
  Handle,
  type Node,
  type NodeProps,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import {
  type CSSProperties,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useCanvasBackgroundTheme } from "@/components/canvas/canvas-background-themes";
import { ImagePreviewView } from "@/components/canvas/image-preview-view";
import { MediaLabelName, mediaLabelColor } from "@/components/canvas/media-label-view";
import { VideoPreviewView } from "@/components/canvas/video-preview-view";
import { NodeFlowAudioNodeCard } from "@/components/node-flow/audio-node";
import { NODE_FLOW_EDGE_TYPES } from "@/components/node-flow/edges";
import { NODE_TITLE_ICONS, NodeFlowFrame } from "@/components/node-flow/nodes-frame";
import {
  NODE_CORNER_BUTTON,
  NODE_OWN_CONTROLS,
  NodeFlowMediaContent,
} from "@/components/node-flow/nodes-media";
import { useNodeFlowZoomVariables } from "@/components/node-flow/nodes-zoom";
import { NodeFlowTextBody } from "@/components/node-flow/text-node";
import { NodeFlowZoom } from "@/components/node-flow/workbench-zoom";
import { env } from "@/env";
import { getNodeFlowNodeSize, type NodeFlowSize } from "@/lib/node-flow-node-size";
import { hasOpenRadixOverlay } from "@/lib/overlay-keyboard";
import { type MeasuredMedia, toSharedFlowDocument } from "@/lib/shared-flow-document";
import { hasSharedDetails, SharedFlowDetails, SharedPromptButton } from "./shared-flow-details";
import "@xyflow/react/dist/style.css";
import "../node-flow/canvas.css";

type SharedNode = Node<{ node: NodeFlowNode; shared: SharedFlowNode }, "shared">;

interface SharedCanvasActions {
  allowCopy: boolean;
  mediaUrl: (media: string) => string;
  measure: (media: string, size: NodeFlowSize) => void;
  select: (id: string) => void;
}

const SharedCanvasContext = createContext<SharedCanvasActions | null>(null);
const FIT = {
  padding: { top: "84px", bottom: "72px", left: "28px", right: "28px" },
  minZoom: 0.05,
  maxZoom: 1,
} as const;
const HIDDEN_HANDLE: CSSProperties = { visibility: "hidden" };

function SharedNodeCard({ id, data, selected, width, height }: NodeProps<SharedNode>) {
  const { t } = useTranslation("nodeFlow");
  const actions = useContext(SharedCanvasContext)!;
  const graph = useReactFlow();
  useNodeFlowZoomVariables();
  const opener = useRef<HTMLButtonElement>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { node, shared } = data;
  const { media } = node;
  const fallback = getNodeFlowNodeSize(node);
  const size = { width: width ?? fallback.width, height: height ?? fallback.height };
  const visual = node.type === "image" || node.type === "video" || node.type === "playlist";
  const title =
    node.title || t(node.type === "playlist" ? "film.title" : (`media.${node.type}` as const));
  const details = hasSharedDetails(shared);

  const open = (keyboard: boolean) => {
    if (node.type === "image" && media) setPreviewOpen(true);
    else if (visual && media) actions.select(id);
    else if (keyboard && details) setDetailsOpen(true);
    else actions.select(id);
  };
  const showWhenFocused = (element: HTMLElement) => {
    if (!element.matches(":focus-visible")) return;
    const card = element.closest("section")?.getBoundingClientRect();
    if (!card) return;
    const inside =
      card.left >= 0 &&
      card.top >= 0 &&
      card.right <= window.innerWidth &&
      card.bottom <= window.innerHeight;
    if (!inside)
      void graph.fitView({
        nodes: [{ id }],
        padding: 0.3,
        maxZoom: Math.max(graph.getZoom(), 0.6),
      });
  };
  const preview = {
    onClose: () => setPreviewOpen(false),
    returnFocusTo: opener.current,
    downloadable: actions.allowCopy,
    actions: details && (
      <SharedPromptButton node={shared} title={title} mediaUrl={actions.mediaUrl} />
    ),
  };
  return (
    <>
      <NodeFlowFrame
        aria-label={title}
        type={node.type}
        media={media}
        size={size}
        selected={selected}
        className={
          visual && media
            ? "cursor-pointer has-[[data-open-node]:focus-visible]:outline-foreground"
            : "has-[[data-open-node]:focus-visible]:outline-foreground"
        }
        label={
          <MediaLabelName
            icon={NODE_TITLE_ICONS[node.type]}
            name={title}
            title={title}
            color={mediaLabelColor(selected)}
            disabled
          />
        }
        onClick={(event) => {
          const { target } = event;
          if (!(target instanceof Element) || !event.currentTarget.contains(target)) return;
          if (!target.closest(NODE_OWN_CONTROLS)) open(false);
        }}
        onLoadedMetadataCapture={(event) => {
          const { target } = event;
          if (!media || !(target instanceof HTMLVideoElement) || !target.videoWidth) return;
          actions.measure(media.id, { width: target.videoWidth, height: target.videoHeight });
        }}
      >
        <button
          ref={opener}
          type="button"
          data-open-node
          className="sr-only"
          onFocus={(event) => showWhenFocused(event.currentTarget)}
          onClick={() => open(true)}
        >
          {t("sharing.open", { title })}
        </button>
        {node.type === "text" && (
          <NodeFlowTextBody text={node.text ?? ""} disabled={false} scrollable={selected} />
        )}
        {node.type === "audio" && <NodeFlowAudioNodeCard node={node} />}
        {visual && (
          <NodeFlowMediaContent
            node={node}
            media={media}
            size={size}
            active={selected}
            playOnActivate
            onPreview={() => setPreviewOpen(true)}
            onImageLoad={(_id, loaded, measured) => {
              actions.measure(loaded.id, measured);
              return true;
            }}
          />
        )}
        {visual && details && (
          <SharedPromptButton
            node={shared}
            title={title}
            mediaUrl={actions.mediaUrl}
            className={`${NODE_CORNER_BUTTON} top-2 right-2 opacity-0 transition-opacity focus-visible:opacity-100 group-hover/node:opacity-100 group-focus-within/node:opacity-100`}
            style={{ transform: "scale(var(--canvas-inv-zoom, 1))", transformOrigin: "top right" }}
          />
        )}
      </NodeFlowFrame>
      <Handle id="in" type="target" position={Position.Left} style={HIDDEN_HANDLE} />
      <Handle id="out" type="source" position={Position.Right} style={HIDDEN_HANDLE} />
      <SharedFlowDetails
        node={shared}
        title={title}
        mediaUrl={actions.mediaUrl}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
      {previewOpen && media && node.type === "image" && (
        <ImagePreviewView src={media.url} alt={title} {...preview} />
      )}
      {previewOpen && media && node.type !== "image" && (
        <VideoPreviewView src={media.url} label={title} {...preview} />
      )}
    </>
  );
}

const NODE_TYPES = { shared: SharedNodeCard };

export function SharedFlowCanvas(props: { projectId: string; flow: SharedFlow }) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

function Canvas({ projectId, flow }: { projectId: string; flow: SharedFlow }) {
  const { t } = useTranslation("nodeFlow");
  const graph = useReactFlow();
  const { theme } = useCanvasBackgroundTheme();
  const [measured, setMeasured] = useState<MeasuredMedia>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const moved = useRef(false);
  const mediaUrl = useCallback(
    (media: string) =>
      `${env.VITE_API_URL}/api/project-review/flow/media?${new URLSearchParams({ projectId, media })}`,
    [projectId],
  );
  const measure = useCallback((media: string, { width, height }: NodeFlowSize) => {
    if (width > 0 && height > 0)
      setMeasured((current) =>
        current[media] ? current : { ...current, [media]: { width, height } },
      );
  }, []);
  const actions = useMemo(
    () => ({ allowCopy: flow.allowCopy, mediaUrl, measure, select: setSelectedId }),
    [flow.allowCopy, measure, mediaUrl],
  );
  const document = useMemo(
    () => toSharedFlowDocument(flow, measured, mediaUrl),
    [flow, measured, mediaUrl],
  );
  const nodes = useMemo(
    () =>
      document.nodes.map(
        (node, index): SharedNode => ({
          id: node.id,
          type: "shared",
          position: node.position,
          ...getNodeFlowNodeSize(node),
          selected: node.id === selectedId,
          data: { node, shared: flow.nodes[index]! },
        }),
      ),
    [document, flow.nodes, selectedId],
  );
  const edges = useMemo(
    () =>
      flow.edges.map(({ id, source, target }) => ({
        id,
        source,
        target,
        type: "flow",
        sourceHandle: "out",
        targetHandle: "in",
      })),
    [flow.edges],
  );
  const fit = useCallback(
    (duration = 0) => {
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      void graph.fitView({ ...FIT, duration: still ? 0 : duration });
    },
    [graph],
  );
  const layout = document.nodes.map(({ position }) => `${position.x},${position.y}`).join();
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new layout is fitted until the viewer moves the canvas
  useEffect(() => {
    if (moved.current) return;
    const frame = requestAnimationFrame(() => fit());
    return () => cancelAnimationFrame(frame);
  }, [fit, layout]);
  useEffect(() => {
    const clear = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !hasOpenRadixOverlay())
        setSelectedId(null);
    };
    window.addEventListener("keydown", clear);
    return () => window.removeEventListener("keydown", clear);
  }, []);
  return (
    <SharedCanvasContext.Provider value={actions}>
      <div
        className="berryon-workflow-canvas relative h-full w-full overflow-hidden"
        style={
          { "--canvas-background": theme.background, "--canvas-dot": theme.dot } as CSSProperties
        }
      >
        <div className="node-flow-canvas">
          <div className="node-flow-stage" data-tool="hand">
            {nodes.length > 0 ? (
              <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={NODE_TYPES}
                edgeTypes={NODE_FLOW_EDGE_TYPES}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable={false}
                nodesFocusable={false}
                edgesFocusable={false}
                deleteKeyCode={null}
                selectionKeyCode={null}
                multiSelectionKeyCode={null}
                panOnScroll
                panOnScrollSpeed={1.2}
                zoomOnDoubleClick={false}
                zoomActivationKeyCode={["Meta", "Control"]}
                minZoom={FIT.minZoom}
                maxZoom={2}
                fitView
                fitViewOptions={FIT}
                colorMode="dark"
                proOptions={{ hideAttribution: true }}
                onMoveStart={(event) => {
                  if (event) moved.current = true;
                }}
                onNodeClick={() => {}}
                onPaneClick={() => setSelectedId(null)}
              />
            ) : (
              <p className="absolute inset-0 grid place-items-center text-muted-foreground text-sm">
                {t("sharing.empty")}
              </p>
            )}
          </div>
          {nodes.length > 0 && (
            <NodeFlowZoom
              onFit={() => {
                moved.current = false;
                fit(180);
              }}
              selectedIds={[]}
              hiddenOnPhone={false}
            />
          )}
        </div>
      </div>
    </SharedCanvasContext.Provider>
  );
}
