import { SidebarSimpleIcon } from "@phosphor-icons/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { JSONContent } from "@tiptap/core";
import {
  type CSSProperties,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { type Editor, type TLUiComponents, Tldraw } from "tldraw";
import "tldraw/tldraw.css";
import { MessageBubble } from "@/components/canvas/agent-message-bubble";
import { useCanvasBackgroundTheme } from "@/components/canvas/canvas-background-themes";
import { CanvasMediaProvider } from "@/components/canvas/canvas-media-preview";
import { CanvasNavigationPanel } from "@/components/canvas/canvas-navigation-panel";
import { CanvasProjectMenu } from "@/components/canvas/canvas-project-menu";
import { CanvasRailToolbar } from "@/components/canvas/canvas-rail-toolbar";
import { getDefaultCanvasUserPreferences } from "@/components/canvas/canvas-user-preferences";
import { ComposerControlRow } from "@/components/canvas/chat-composer-controls";
import {
  buildComposerReferenceContent,
  type SerializedComposerDocument,
} from "@/components/canvas/chat-composer-document";
import {
  ChatComposerEditor,
  type ChatComposerEditorHandle,
} from "@/components/canvas/chat-composer-editor";
import type { ComposerReferenceAttrs } from "@/components/canvas/chat-composer-reference-node";
import { getChatModePlaceholderKey } from "@/components/canvas/chat-mode-content";
import { canvasAssetUrls, canvasShapeUtils } from "@/components/canvas/tldraw-config";
import { BetaBadge } from "@/components/common/beta-badge";
import { LoadingScreen } from "@/components/loading-screen";
import { PopoverPortalContainerContext } from "@/components/ui/popover";
import { buildCdnImageUrl } from "@/lib/cdn-transform";
import { AGENT_PANEL_DEFAULT_WIDTH } from "@/stores/agent-panel-layout";
import type { ChatMessage } from "@/stores/agent-store-types";
import { IMAGE_MODELS, VIDEO_MODELS } from "@/stores/ai-store-constants";
import { useAgentStore } from "@/stores/use-agent-store";
import type { HomeDemoCopy } from "../../../data/locales/home-demo";
import { HomeDemoCursor } from "./HomeDemoCursor";
import { applyDemoCanvasAt, findDemoVideoShape } from "./home-demo-canvas";
import {
  type ComposerState,
  composerAt,
  DEMO_MEDIA,
  DEMO_VIDEO_MODEL,
  isWorkingAt,
  messagesAt,
  modelPreferencesAt,
  SEL,
  T,
} from "./home-demo-script";

export const STAGE_SIZE = { width: 1440, height: 900 } as const;

// The canvas page's own chrome: tldraw's menus hidden, Berryon's navigation bar and rail in
// front. Stable identity: a fresh object on every render remounts the tldraw editor.
// biome-ignore format: compact null panel config, as in tldraw-canvas.tsx
const hiddenPanels = { StylePanel: null, MainMenu: null, PageMenu: null, ActionsMenu: null, HelpMenu: null, QuickActions: null, HelperButtons: null, DebugMenu: null, DebugPanel: null, MenuPanel: null, TopPanel: null, SharePanel: null, ImageToolbar: null, VideoToolbar: null, Toolbar: null, ContextMenu: null } satisfies Partial<TLUiComponents>;
function DemoCanvasChrome() {
  return <CanvasRailToolbar />;
}
const tldrawComponents = {
  ...hiddenPanels,
  LoadingScreen,
  NavigationPanel: CanvasNavigationPanel,
  InFrontOfTheCanvas: DemoCanvasChrome,
};
const noop = () => undefined;

async function preloadDemoMedia() {
  const sources = [
    DEMO_MEDIA.product,
    ...DEMO_MEDIA.compare,
    ...DEMO_MEDIA.looks,
    DEMO_MEDIA.scene,
    ...Object.values(DEMO_MEDIA.layers),
  ];
  const urls = sources.flatMap((src) => [
    src,
    buildCdnImageUrl(src, { preset: "preview" }),
    buildCdnImageUrl(src, { preset: "previewCard" }),
  ]);
  await Promise.all(
    urls.map((src) => {
      const image = new Image(); // cdn-image-ok: warms the CDN URLs CdnImage requests next
      image.crossOrigin = "anonymous";
      image.src = src;
      return image.decode().catch(() => undefined);
    }),
  );
}

/** Fixture data so the real composer controls render signed-out without touching the API. */
function createDemoQueryClient() {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: Number.POSITIVE_INFINITY,
        retry: false,
        refetchOnMount: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    },
  });
  client.setQueryData(["user", "me"], {
    plan: { effectiveTier: "pro" },
    balanceMicroUsd: 18_420_000,
  });
  return client;
}

/**
 * The demo drives the shared Agent store (model preferences, working state). Snapshot it on
 * mount and put it back on unmount, so a visitor who navigates on into /app starts clean.
 */
function useIsolatedAgentStore() {
  useLayoutEffect(() => {
    const { chatAutoModel, chatImageModels, chatVideoModels, chatComposerMode, isWorking } =
      useAgentStore.getState();
    const { isOpen } = useAgentStore.getState();
    // The rail and navigation bar lay out around an open Agent panel.
    useAgentStore.setState({ chatComposerMode: "agent", isOpen: true });
    return () => {
      useAgentStore.setState({
        chatAutoModel,
        chatImageModels,
        chatVideoModels,
        chatComposerMode,
        isWorking,
        isOpen,
      });
    };
  }, []);
}

function syncAgentStore(t: number) {
  const prefs = modelPreferencesAt(t);
  const state = useAgentStore.getState();
  const enabled: readonly string[] = prefs.enabled;
  const imageModels = IMAGE_MODELS.filter((model) => enabled.includes(model.id));
  const sameModels =
    state.chatImageModels.length === imageModels.length &&
    state.chatImageModels.every((model, index) => model.id === imageModels[index]?.id);
  const isWorking = isWorkingAt(t);
  const videoModels = VIDEO_MODELS.filter((model) => model.id === DEMO_VIDEO_MODEL.id);
  if (
    state.chatAutoModel !== prefs.auto ||
    !sameModels ||
    state.isWorking !== isWorking ||
    state.chatVideoModels[0]?.id !== DEMO_VIDEO_MODEL.id
  ) {
    useAgentStore.setState({
      chatAutoModel: prefs.auto,
      chatImageModels: imageModels,
      // The launch film later in the story uses Seedance 2.0, so it is the video pick.
      chatVideoModels: videoModels,
      isWorking,
    });
  }
}

/** Keep message object identity stable while content is unchanged, so memoized bubbles skip. */
function useStableMessages(messages: ChatMessage[]) {
  const cache = useRef(new Map<string, { key: string; message: ChatMessage }>());
  return messages.map((message) => {
    const key = JSON.stringify(message.segments);
    const cached = cache.current.get(message.id);
    if (cached?.key === key) return cached.message;
    cache.current.set(message.id, { key, message });
    return message;
  });
}

const ChatList = memo(function ChatList({ messages }: { messages: ChatMessage[] }) {
  const listRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = list.scrollHeight;
  });
  return (
    <div ref={listRef} className="min-h-0 flex-1 space-y-3 overflow-hidden px-4 py-4">
      {messages.map((message) => (
        <MessageBubble key={message.id} message={message} onRetry={noop} />
      ))}
    </div>
  );
});

function composerDocument(state: ComposerState): SerializedComposerDocument {
  const references: ComposerReferenceAttrs[] = state.refs.map((ref) => ({
    id: `home-demo-${ref.label}`,
    url: ref.url,
    uploadedUrl: ref.url,
    label: ref.label,
    pending: false,
    uploadState: "ready",
  }));
  const content: JSONContent[] = [...buildComposerReferenceContent(references)];
  if (state.text) content.push({ type: "text", text: state.text });
  return {
    content: [],
    text: state.text,
    references,
    pins: [],
    editorJson: {
      type: "doc",
      content: [{ type: "paragraph", ...(content.length ? { content } : {}) }],
    },
  };
}

function DemoComposer({ copy, t }: { copy: HomeDemoCopy; t: number }) {
  const { t: translate } = useTranslation("canvas");
  const editorRef = useRef<ChatComposerEditorHandle>(null);
  const shellRef = useRef<HTMLDivElement>(null);
  const appliedRef = useRef("");
  const [, retry] = useState(0);
  const target = composerAt(copy, t);
  const working = isWorkingAt(t);

  useLayoutEffect(() => {
    const key = JSON.stringify(target);
    if (appliedRef.current === key) return;
    // tiptap mounts its view a beat after the component; wait for it before writing.
    if (!editorRef.current || !shellRef.current?.querySelector(".ProseMirror")) {
      const frame = requestAnimationFrame(() => retry((n) => n + 1));
      return () => cancelAnimationFrame(frame);
    }
    // restore() sets content without focusing, so the demo never steals the visitor's focus.
    editorRef.current.restore(composerDocument(target));
    appliedRef.current = key;
  });

  return (
    <div className="px-3 pb-3 pt-2">
      <div
        ref={shellRef}
        data-agent-composer-shell
        className="chat-composer-agent-surface relative overflow-hidden rounded-[24px] border border-border bg-background/74 shadow-[inset_0_1px_0_hsl(var(--foreground)/0.04),0_18px_42px_hsl(var(--background)/0.46)]"
      >
        <div className="relative min-h-[118px] px-4 pb-2 pt-4">
          <ChatComposerEditor
            ref={editorRef}
            value=""
            disabled={false}
            mentionItems={[]}
            getReferenceLabel={(index) => translate("chat.referenceMentionLabel", { index })}
            placeholder={translate(getChatModePlaceholderKey("agent", false))}
            onChange={noop}
            onBlur={noop}
            onFocus={noop}
            onSubmit={noop}
          />
        </div>
        <div data-home-demo-models>
          <ComposerControlRow
            currentPrompt={target.text}
            hasReferenceImages={target.refs.length > 0}
            referenceCount={target.refs.length}
            referenceDisabled
            canUseSelectedCanvasImages={false}
            onInsertMentionTrigger={noop}
            onInsertPrompt={noop}
            onUploadReference={noop}
            onPickReferenceFromCanvas={noop}
            onUseSelectedCanvasReferences={noop}
            isWorking={working}
            isSubmitting={false}
            canSend={target.text.length > 0}
            onSend={noop}
            onInterrupt={noop}
          />
        </div>
      </div>
    </div>
  );
}

/** Open or close the real model-preferences popover by clicking its real trigger. */
function syncModelPopover(root: HTMLElement, t: number) {
  const prefs = modelPreferencesAt(t);
  const trigger = root.querySelector<HTMLButtonElement>(SEL.modelTrigger);
  if (!trigger) return;
  const open = trigger.getAttribute("aria-expanded") === "true";
  if (open !== prefs.open) trigger.click();
  const popover = root.querySelector<HTMLElement>("[data-radix-popper-content-wrapper]");
  if (!popover) return;
  popover.setAttribute("data-home-demo-popover", "");
  const list = popover.querySelector<HTMLElement>('[role="tabpanel"][data-state="active"]');
  if (!list) return;
  const rows = [...list.querySelectorAll<HTMLElement>("[role=checkbox]")];
  const top = (name: string) =>
    rows.find((row) => row.getAttribute("aria-label") === name)?.offsetTop ?? 0;
  const stops = [0, top("Nano Banana 2") - 120, top("Flux 2 Pro") - 120].map((y) => Math.max(0, y));
  const step = Math.min(1, prefs.scroll);
  const y =
    prefs.scroll <= 1
      ? stops[0] + (stops[1] - stops[0]) * step
      : stops[1] + (stops[2] - stops[1]) * (prefs.scroll - 1);
  list.scrollTop = y;
}

/** Mute, then press the real play button on the finished video card. */
function syncVideo(root: HTMLElement, editor: Editor, t: number) {
  const video = findDemoVideoShape(editor);
  if (!video) return;
  const element = root.querySelector<HTMLElement>(`[data-shape-id="${video.id}"]`);
  if (!element) return;
  element.setAttribute("data-home-demo-video", "");
  const media = element.querySelector("video");
  const play = element.querySelector<HTMLButtonElement>("button");
  play?.setAttribute("data-home-demo-video-play", "");
  if (media && t >= T.play && media.paused && !element.hasAttribute("data-home-demo-played")) {
    media.muted = true;
    element.setAttribute("data-home-demo-played", "");
    play?.click();
  }
}

export interface HomeDemoStageProps {
  copy: HomeDemoCopy;
  /** Elapsed demo time in ms. The parent owns the clock. */
  t: number;
  /** A poster moment: no cursor and no video playback. */
  still?: boolean;
  /** Cursor size multiplier; film footage uses a large cursor so it reads at 1080p. */
  cursorScale?: number;
  onReady?: () => void;
}

/**
 * The product demo: Berryon's real canvas, Agent message bubbles and composer, rendered with
 * fixture data and driven by `home-demo-script.ts`. It never calls the API.
 */
export default function HomeDemoStage({
  copy,
  t,
  still = false,
  cursorScale = 1,
  onReady,
}: HomeDemoStageProps) {
  // Image shapes and chat bubbles read the canvas namespace; load it before the editor mounts.
  const { t: translate, ready: i18nReady } = useTranslation("canvas");
  const rootRef = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const queryClient = useMemo(createDemoQueryClient, []);
  useIsolatedAgentStore();

  const handleMount = useCallback((mounted: Editor) => {
    mounted.user.updateUserPreferences(getDefaultCanvasUserPreferences("dark"));
    mounted.updateInstanceState({ isReadonly: false, isGridMode: false });
    if (import.meta.env.DEV)
      (globalThis as { __homeDemoEditor?: Editor }).__homeDemoEditor = mounted;
    setEditor(mounted);
  }, []);

  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    // Decode every image the story shows, at every size the canvas may ask the CDN for, so a
    // result never lands as an empty frame first.
    void preloadDemoMedia().then(() => {
      if (!cancelled) onReady?.();
    });
    return () => {
      cancelled = true;
    };
  }, [editor, onReady]);

  useLayoutEffect(() => {
    syncAgentStore(t);
    if (editor) applyDemoCanvasAt(editor, copy, t);
    const node = rootRef.current;
    if (node) syncModelPopover(node, t);
    if (node && editor && !still) syncVideo(node, editor, t);
  }, [copy, editor, still, t]);

  const messages = useStableMessages(messagesAt(copy, t));
  const { theme } = useCanvasBackgroundTheme();
  const canvasStyle = {
    "--canvas-background": theme.background,
    "--canvas-dot": theme.dot,
    "--agent-dock-inset": `${AGENT_PANEL_DEFAULT_WIDTH}px`,
  } as CSSProperties;

  return (
    <QueryClientProvider client={queryClient}>
      <PopoverPortalContainerContext.Provider value={root}>
        <div
          ref={(node) => {
            rootRef.current = node;
            setRoot(node);
          }}
          data-home-demo-stage
          className="dark relative isolate overflow-hidden bg-background text-foreground"
          style={{ width: STAGE_SIZE.width, height: STAGE_SIZE.height }}
        >
          {/* Same structure as the canvas page: full-bleed tldraw, the Agent docked on the left. */}
          <CanvasMediaProvider projectKey="home-demo">
            <div
              className="berryon-workflow-canvas pointer-events-none absolute inset-0"
              style={canvasStyle}
            >
              {i18nReady ? (
                <Tldraw
                  assetUrls={canvasAssetUrls}
                  shapeUtils={canvasShapeUtils}
                  components={tldrawComponents}
                  onMount={handleMount}
                  autoFocus={false}
                />
              ) : null}
            </div>
          </CanvasMediaProvider>
          <aside
            className="absolute inset-y-0 left-0 z-200 flex flex-col border-border/80 border-r bg-popover/82 shadow-[18px_0_48px_hsl(var(--background)/0.28)] backdrop-blur-md"
            style={{ width: AGENT_PANEL_DEFAULT_WIDTH }}
          >
            <div className="flex items-center gap-1 border-border/60 border-b py-1.5 pr-2 pl-1.5">
              <div className="flex min-w-0 flex-1 items-center">
                <CanvasProjectMenu
                  variant="embedded"
                  projectName={copy.projectName}
                  isSaving={false}
                  saveStatus="saved"
                />
              </div>
              <BetaBadge label={translate("chat.betaLabel")} className="shrink-0" />
              <span className="shrink-0 rounded-[10px] p-1.5 text-muted-foreground">
                <SidebarSimpleIcon className="h-4 w-4" />
              </span>
            </div>
            <ChatList messages={messages} />
            <div className="relative border-t border-border/80 bg-[linear-gradient(180deg,hsl(var(--popover)/0.96),hsl(var(--popover)/0.9))]">
              <DemoComposer copy={copy} t={t} />
            </div>
          </aside>
          {editor && root && !still ? (
            <HomeDemoCursor root={root} editor={editor} t={t} scale={cursorScale} />
          ) : null}
        </div>
      </PopoverPortalContainerContext.Provider>
    </QueryClientProvider>
  );
}
