import { Plus, SpinnerGap } from "@phosphor-icons/react";
import { useRef, useState } from "react";
import { openApiKeySettings } from "@/lib/api-keys";
import { isComposingKey } from "@/lib/ime-keyboard";
import { cn } from "@/lib/utils";
import { StudioAddMediaTile, StudioMediaTile } from "./studio-media-slot";
import { StudioModeSwitch } from "./studio-mode-switch";
import type { StudioComposerMode, StudioLocale } from "./studio-models";
import { MAX_AGENT_REFERENCES, type StudioAgentComposer } from "./use-studio-agent-composer";

export function StudioAgentDock({
  locale,
  modes,
  onModeChange,
  prompt,
  onPromptChange,
  composer,
  keyMissing,
}: {
  locale: StudioLocale;
  modes: readonly StudioComposerMode[];
  onModeChange: (mode: StudioComposerMode) => void;
  prompt: string;
  onPromptChange: (value: string) => void;
  composer: StudioAgentComposer;
  keyMissing: boolean;
}) {
  const isZh = locale === "zh-CN";
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const { references, addFiles, remove, retry, canSubmit, submitting, submit } = composer;
  const wide = references.length >= 2;

  return (
    <div className="pointer-events-none sticky bottom-3 z-30 mx-auto w-full max-w-4xl px-2 sm:bottom-5 sm:px-0">
      <fieldset
        data-studio-composer-dock
        data-studio-agent-dock
        inert={submitting}
        aria-busy={submitting}
        aria-label="Agent"
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes("Files")) return;
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          addFiles(Array.from(event.dataTransfer.files));
        }}
        className={cn(
          "studio-dock pointer-events-auto relative m-0 min-w-0 rounded-2xl border p-3 sm:p-3.5",
          dragging && "ring-2 ring-ring",
        )}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          multiple
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = "";
            addFiles(files);
          }}
        />
        <div className={cn("flex gap-3", wide ? "flex-col" : "items-start")}>
          <div className="flex max-w-full shrink-0 flex-wrap items-center gap-1.5">
            {references.map((item, index) => (
              <StudioMediaTile
                key={item.id}
                previewUrl={item.previewUrl}
                label={isZh ? `图 ${index + 1}` : `Img ${index + 1}`}
                uploading={item.uploading}
                failed={item.failed}
                errorMessage={item.errorMessage}
                isZh={isZh}
                removeLabel={isZh ? "移除参考图" : "Remove reference"}
                onRemove={() => remove(item.id)}
                onRetry={() => retry(item.id)}
              />
            ))}
            {references.length < MAX_AGENT_REFERENCES ? (
              <StudioAddMediaTile
                data-studio-add-ref
                icon={<Plus className="size-4" />}
                label={isZh ? "参考图" : "Image"}
                onClick={() => inputRef.current?.click()}
              />
            ) : null}
          </div>
          <textarea
            value={prompt}
            data-studio-prompt-input
            aria-label={isZh ? "提示词" : "Prompt"}
            rows={1}
            onChange={(event) => onPromptChange(event.target.value)}
            onKeyDown={(event) => {
              if (isComposingKey(event.nativeEvent) || event.key !== "Enter") return;
              if (!event.metaKey && !event.ctrlKey) return;
              event.preventDefault();
              if (!keyMissing) void submit();
            }}
            placeholder={
              isZh
                ? "说说你要做什么，Agent 会在设计画布上一步步完成"
                : "Describe the project. Agent plans it and works on a design canvas"
            }
            className="max-h-28 min-h-14 w-full min-w-0 flex-1 resize-none bg-transparent py-1 text-sm leading-6 text-foreground placeholder:text-muted-foreground/80 focus:outline-none"
          />
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <StudioModeSwitch locale={locale} modes={modes} value="agent" onChange={onModeChange} />
          <button
            type="button"
            data-studio-submit
            disabled={!keyMissing && !canSubmit}
            onClick={() => (keyMissing ? openApiKeySettings() : void submit())}
            className="studio-cta ml-auto inline-flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-45"
          >
            {submitting ? <SpinnerGap className="size-3.5 animate-spin" /> : null}
            {keyMissing
              ? isZh
                ? "添加 API 密钥"
                : "Add API key"
              : isZh
                ? "在画布上开始"
                : "Start on canvas"}
          </button>
        </div>
        {keyMissing ? (
          <p data-studio-key-notice className="mt-2 text-[13px] text-muted-foreground">
            {isZh
              ? "Agent 需要一个对话模型密钥：OpenAI、Anthropic 或 DeepSeek"
              : "Agent needs a chat model key from OpenAI, Anthropic or DeepSeek"}
          </p>
        ) : null}
      </fieldset>
    </div>
  );
}
