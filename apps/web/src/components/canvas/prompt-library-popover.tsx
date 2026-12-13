import { MagnifyingGlassIcon, PlusIcon, TextAaIcon } from "@phosphor-icons/react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  type MenuPopoverControl,
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useAssetList } from "@/hooks/use-assets";
import { cn } from "@/lib/utils";

interface PromptLibraryPopoverProps {
  menuControl?: MenuPopoverControl;
  currentPrompt: string;
  onSelectPrompt?: (prompt: string) => void;
  onAppendPrompt?: (prompt: string) => void;
  onInsertPrompt?: (prompt: string) => void;
}

export function PromptLibraryPopover({
  menuControl,
  currentPrompt,
  onSelectPrompt,
  onAppendPrompt,
  onInsertPrompt,
}: PromptLibraryPopoverProps) {
  const { t } = useTranslation("assets");
  const [internalOpen, setInternalOpen] = useState(false);
  const open = menuControl?.open ?? internalOpen;
  const setOpen = menuControl?.onOpenChange ?? setInternalOpen;
  const [search, setSearch] = useState("");
  const { data, isLoading } = useAssetList({
    type: "prompt",
    search,
    enabled: open,
  });

  const prompts = useMemo(
    () => (data?.items ?? []).filter((item) => item.type === "prompt" && item.content),
    [data],
  );
  const canAppend = currentPrompt.trim().length > 0 && Boolean(onAppendPrompt);

  const handleSelect = (content: string | null | undefined) => {
    const prompt = content?.trim();
    if (!prompt) return;
    if (onInsertPrompt) {
      onInsertPrompt(prompt);
    } else {
      onSelectPrompt?.(prompt);
    }
    setOpen(false);
  };

  const handleAppend = (content: string | null | undefined) => {
    const prompt = content?.trim();
    if (!prompt) return;
    onAppendPrompt?.(prompt);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {menuControl ? (
        <PopoverAnchor virtualRef={menuControl.anchorRef} />
      ) : (
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors",
              "hover:bg-accent/80 hover:text-foreground",
              open && "bg-background/90 text-foreground",
            )}
            aria-label={t("promptLibrary.open")}
            title={t("promptLibrary.open")}
          >
            <TextAaIcon className="h-4 w-4" />
          </button>
        </PopoverTrigger>
      )}
      <PopoverContent
        onEscapeKeyDown={() => menuControl?.anchorRef.current?.focus()}
        align={menuControl ? "start" : "end"}
        side="top"
        sideOffset={8}
        collisionPadding={12}
        style={{ zIndex: 300 }}
        className="w-[min(420px,calc(100vw-32px))] overflow-hidden rounded-xl border-border/80 bg-popover/95 p-0 shadow-[0_24px_60px_rgba(0,0,0,0.5)] backdrop-blur-xl"
        onWheel={(e) => {
          if (Math.abs(e.deltaX) > 0) e.preventDefault();
        }}
      >
        <div className="border-b border-border/70 px-3.5 py-3">
          <div className="flex items-center gap-2 rounded-lg border border-input bg-background px-2.5 py-1.5">
            <MagnifyingGlassIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-hidden placeholder:text-muted-foreground"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("promptLibrary.search")}
            />
          </div>
        </div>
        <div className="max-h-[300px] overflow-y-auto p-1.5">
          {isLoading ? (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">
              {t("promptLibrary.loading")}
            </div>
          ) : prompts.length === 0 ? (
            <div className="px-3 py-8 text-center text-sm text-muted-foreground">
              {t("promptLibrary.empty")}
            </div>
          ) : (
            prompts.map((prompt) => (
              <div
                key={prompt.id}
                className="group flex items-start gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-accent/70"
              >
                <button
                  type="button"
                  className="min-w-0 flex-1 text-left"
                  onClick={() => handleSelect(prompt.content)}
                >
                  <div className="truncate text-sm font-medium text-foreground">{prompt.title}</div>
                  <div className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {prompt.content}
                  </div>
                </button>
                {canAppend && !onInsertPrompt ? (
                  <button
                    type="button"
                    className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-background hover:text-foreground group-hover:opacity-100 focus-visible:opacity-100"
                    onClick={() => handleAppend(prompt.content)}
                    aria-label={t("promptLibrary.append")}
                    title={t("promptLibrary.append")}
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
