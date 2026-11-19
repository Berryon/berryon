import {
  ArrowDownIcon,
  ArrowUpIcon,
  AtIcon,
  CheckCircleIcon,
  ImageIcon,
  VideoCameraIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CdnImage } from "@/components/common/cdn-image";
import { type HomeCanvasMode, homeCanvasChatCopy } from "../../data/locales/home-canvas-chat";
import type { MarketingLocale } from "../../lib/i18n";
import { marketingAssetUrl } from "../../lib/marketing-assets";

type Props = {
  locale: MarketingLocale;
};

const modeOrder: readonly HomeCanvasMode[] = ["agent", "image", "video"];

function FakeAgentMark({ className }: { className?: string }) {
  const clipId = useId();
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M22.6 20.8C16.8 21.5 11.8 23.3 8.7 27.4c-.8 1.3-1.2 2.8-1.2 4.3v19.1c0 4 3.5 7.1 7.5 6.6l35.7-4.2c3.3-.4 5.8-3.2 5.8-6.6v-14c0-6.7-5.9-11.4-13.5-11.7l-1.7-.1Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path d="M8.2 34.9c7.9 4.7 15.3 2.5 23.1-.1 8.8-2.9 16.8-6.6 25.1-3.2" />
        <path d="M7.9 42.5c8.8 4.7 17.1 2.3 25.1-.4 8.3-2.8 15.5-5.2 23.5-2.3" />
        <path d="M7.9 50.1c9 4.3 17.4 2.2 25.7-.5 8.2-2.6 15.3-4.6 22.8-2" />
      </g>
      <path d="M22.6 20.8C16.8 21.5 11.8 23.3 8.7 27.4c-.8 1.3-1.2 2.8-1.2 4.3v19.1c0 4 3.5 7.1 7.5 6.6l35.7-4.2c3.3-.4 5.8-3.2 5.8-6.6v-14c0-6.7-5.9-11.4-13.5-11.7l-1.7-.1" />
      <circle cx="32" cy="16" r="10.5" fill="hsl(var(--card))" />
    </svg>
  );
}

function ModeIcon({ mode, className }: { mode: HomeCanvasMode; className?: string }) {
  if (mode === "agent") return <FakeAgentMark className={className} />;
  if (mode === "video") return <VideoCameraIcon className={className} weight="fill" />;
  return <ImageIcon className={className} weight="fill" />;
}

function MessageContext({ position }: { position: "top" | "bottom" }) {
  return (
    <div
      aria-hidden="true"
      className="space-y-2 opacity-20"
      data-testid={`home-message-context-${position}`}
    >
      <div className="h-9 w-[72%] rounded-[14px] bg-black/10" />
      <div className="ml-auto h-11 w-[58%] rounded-[14px] bg-black/10" />
    </div>
  );
}

export function HomeCanvasChat({ locale }: Props) {
  const copy = homeCanvasChatCopy[locale];
  const [mode, setMode] = useState<HomeCanvasMode>("agent");
  const [modeSelected, setModeSelected] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);
  const activeMode = copy.modes.find((item) => item.id === mode) ?? copy.modes[0];

  const updateAtBottom = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight <= 32);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    const example = el?.querySelector<HTMLElement>(`[data-example-mode="${mode}"]`);
    if (!el || !example) return;
    const top = example.offsetTop - (el.clientHeight - example.clientHeight) / 2;
    el.scrollTo({
      top: Math.max(0, top),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
    updateAtBottom();
  }, [mode, updateAtBottom]);

  useEffect(() => {
    if (modeSelected || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => {
      setMode(
        (current) => modeOrder[(modeOrder.indexOf(current) + 1) % modeOrder.length] ?? "agent",
      );
    }, 6000);
    return () => window.clearInterval(timer);
  }, [modeSelected]);

  const selectMode = (nextMode: HomeCanvasMode) => {
    setMode(nextMode);
    setModeSelected(true);
  };

  const jumpToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    setAtBottom(true);
  };

  return (
    <aside
      className="home-canvas-chat flex min-h-0 w-full flex-col border-black/8 bg-[hsl(var(--card)/0.92)] shadow-[-12px_0_32px_rgba(26,26,26,0.06)] backdrop-blur-md lg:border-l"
      data-testid="home-canvas-chat"
    >
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2">
          <FakeAgentMark className="h-5 w-5 text-foreground" />
          <div>
            <p className="text-sm font-semibold text-foreground">{copy.panelTitle}</p>
            <p className="text-[11px] text-muted-foreground">{copy.panelSubtitle}</p>
          </div>
        </div>
        <button
          type="button"
          className="rounded-[10px] p-1.5 text-muted-foreground transition-colors hover:bg-black/5 hover:text-foreground"
          aria-label={copy.closeLabel}
        >
          <XIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="border-black/8 border-y px-3 py-2.5">
        <fieldset className="grid grid-cols-3 gap-1 rounded-[12px] bg-black/4 p-1">
          <legend className="sr-only">{copy.modeLabel}</legend>
          {copy.modes.map((option) => (
            <button
              aria-controls="home-mode-transcript"
              aria-pressed={option.id === mode}
              className="flex h-8 items-center justify-center gap-1.5 rounded-[9px] px-2 text-xs font-medium text-muted-foreground transition-[background-color,color,box-shadow] aria-pressed:bg-white aria-pressed:text-foreground aria-pressed:shadow-xs"
              data-testid={`home-mode-option-${option.id}`}
              id={`home-mode-${option.id}`}
              key={option.id}
              onClick={() => selectMode(option.id)}
              type="button"
            >
              <ModeIcon mode={option.id} className="h-3.5 w-3.5 shrink-0" />
              <span>{option.label}</span>
            </button>
          ))}
        </fieldset>
        <p
          className="mt-2 min-h-4 px-1 text-[11px] text-muted-foreground"
          data-testid="home-mode-hint"
        >
          {activeMode.hint}
        </p>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={updateAtBottom}
          className="home-canvas-chat-scroll h-full overflow-y-auto overscroll-contain px-4 py-4"
          data-testid="home-canvas-chat-scroll"
        >
          <div
            aria-label={copy.historyLabel}
            className="space-y-5"
            data-mode={mode}
            data-testid="home-mode-transcript"
            id="home-mode-transcript"
            role="log"
          >
            <MessageContext position="top" />
            {copy.examples.map((example) => {
              const option = copy.modes.find((item) => item.id === example.mode) ?? copy.modes[0];
              const active = example.mode === mode;
              return (
                <section
                  aria-current={active ? "true" : undefined}
                  className={`relative space-y-3 border-l-2 pl-3 transition-[border-color,opacity] duration-300 motion-reduce:transition-none ${
                    active ? "border-foreground opacity-100" : "border-black/10 opacity-35"
                  }`}
                  data-active={active ? "true" : undefined}
                  data-example-mode={example.mode}
                  key={example.mode}
                >
                  <div className="flex items-center gap-2 text-[11px]">
                    <ModeIcon mode={example.mode} className="h-3.5 w-3.5 shrink-0" />
                    <span className="font-semibold text-foreground">{option.label}</span>
                    <span className="truncate text-muted-foreground">{option.hint}</span>
                  </div>
                  {example.messages.map((message) => {
                    if (message.role === "user") {
                      return (
                        <div className="flex justify-end" key={message.id}>
                          <div className="max-w-[82%] rounded-[14px] bg-black/6 px-4 py-2.5 text-sm leading-relaxed text-foreground">
                            <span className="whitespace-pre-wrap wrap-break-word">
                              {message.text}
                            </span>
                          </div>
                        </div>
                      );
                    }
                    if (message.role === "task") {
                      return (
                        <div className="flex flex-col items-start" key={message.id}>
                          <div className="w-full max-w-[260px] overflow-hidden rounded-[14px] border border-black/8 bg-black/4 p-3 text-sm text-foreground">
                            <div className="mb-2 flex items-center justify-between gap-3">
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-muted-foreground shadow-[inset_0_0_0_1px_rgba(26,26,26,0.08)]">
                                  <ModeIcon mode={message.media.kind} className="h-3.5 w-3.5" />
                                </span>
                                <span className="truncate font-medium">{message.title}</span>
                              </div>
                              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white px-2 py-1 text-[11px] text-muted-foreground shadow-[inset_0_0_0_1px_rgba(26,26,26,0.08)]">
                                <CheckCircleIcon className="h-3.5 w-3.5 text-[#22C55E]" />
                                {message.status}
                              </span>
                            </div>
                            <div className="overflow-hidden rounded-[10px] border border-black/6 bg-white">
                              {message.media.kind === "video" ? (
                                <video
                                  aria-label={message.media.alt}
                                  autoPlay
                                  className="aspect-video w-full object-cover"
                                  controls
                                  loop
                                  muted
                                  playsInline
                                  preload="metadata"
                                  src={marketingAssetUrl(message.media.src)}
                                  crossOrigin="anonymous"
                                />
                              ) : (
                                <CdnImage
                                  src={message.media.src}
                                  alt={message.media.alt}
                                  className="aspect-4/5 w-full object-cover"
                                  width="208"
                                  height="260"
                                />
                              )}
                            </div>
                            <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">
                              {message.prompt}
                            </p>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="flex flex-col items-start" key={message.id}>
                        <div className="max-w-[82%] rounded-[14px] bg-black/4 px-4 py-3 text-sm leading-relaxed text-foreground">
                          <p className="whitespace-pre-wrap wrap-break-word">{message.text}</p>
                        </div>
                      </div>
                    );
                  })}
                </section>
              );
            })}
            <MessageContext position="bottom" />
          </div>
        </div>
        {atBottom ? null : (
          <button
            type="button"
            onClick={jumpToBottom}
            aria-label={copy.scrollToBottom}
            className="absolute bottom-3 left-1/2 z-20 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-black/8 bg-white text-foreground shadow-[0_8px_24px_rgba(26,26,26,0.12)] transition-colors hover:bg-black/4"
          >
            <ArrowDownIcon className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="relative border-t border-black/8 bg-[linear-gradient(180deg,hsl(var(--card)/0.96),hsl(var(--card)/0.9))]">
        <div className="px-3 pb-3 pt-2">
          <div className="relative overflow-hidden rounded-[24px] border border-black/8 bg-white/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.7),0_12px_28px_rgba(26,26,26,0.06)]">
            <div className="min-h-30 px-4 pb-2 pt-4">
              <label className="sr-only" htmlFor="home-canvas-chat-draft">
                {copy.placeholder}
              </label>
              <textarea
                id="home-canvas-chat-draft"
                className="h-18 w-full resize-none bg-transparent text-sm leading-6 text-foreground outline-hidden placeholder:text-muted-foreground"
                placeholder={`${copy.placeholder} ${copy.composerHint}`}
                rows={3}
              />
            </div>
            <div className="flex items-center justify-between gap-3 px-3 pb-3 pt-1">
              <div className="flex min-w-0 items-center gap-1.5">
                <span
                  className="flex h-8 min-w-0 items-center gap-1.5 rounded-full bg-black/5 px-2.5 text-xs font-medium text-foreground"
                  data-mode={mode}
                  data-testid="home-composer-mode"
                >
                  <ModeIcon mode={mode} className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {copy.nextMessageLabel} · {activeMode.label}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={copy.mentionLabel}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black/5 text-muted-foreground transition-colors hover:bg-black/8 hover:text-foreground"
                >
                  <AtIcon className="h-4 w-4" weight="bold" />
                </button>
              </div>
              <button
                type="button"
                aria-label={copy.sendLabel}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-transform hover:bg-black active:scale-95 motion-reduce:transform-none"
              >
                <ArrowUpIcon className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
