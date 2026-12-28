import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import type { NodeFlowNode } from "@repo/shared";
import { type KeyboardEvent, type ReactElement, useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import {
  computeNextIndex,
  getNodeFlowSearchTypeLabelKey,
  getSearchEscapeStep,
  NODE_FLOW_SEARCH_TYPES,
  type NodeFlowNodeType,
  type NodeFlowSearchResult,
  queryNodes,
  toggleSearchType,
} from "@/lib/node-flow-search";
import {
  hasOpenOverlaySurface,
  isEditableKeyboardTarget,
  ownsOverlayKeyboard,
} from "@/lib/overlay-keyboard";
import { isComposingKey } from "./ime-keyboard";
import { NodeFlowSearchResults } from "./node-search-results";
import { nodeFlowWheelGuard } from "./wheel-guard";

export interface NodeFlowSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nodes: readonly NodeFlowNode[];
  onLocate: (nodeId: string) => void;
}

export function NodeFlowSearch(props: NodeFlowSearchProps): ReactElement | null {
  const { open, onOpenChange } = props;
  useEffect(() => {
    const find = (event: globalThis.KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.shiftKey ||
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "f" ||
        isComposingKey(event) ||
        isEditableKeyboardTarget(event.target) ||
        ownsOverlayKeyboard(event.target) ||
        hasOpenOverlaySurface()
      )
        return;
      event.preventDefault();
      onOpenChange(true);
    };
    if (open) return;
    window.addEventListener("keydown", find);
    return () => window.removeEventListener("keydown", find);
  }, [open, onOpenChange]);
  if (!props.open) return null;
  return <NodeFlowSearchPanel {...props} />;
}

function NodeFlowSearchPanel({ onOpenChange, nodes, onLocate }: NodeFlowSearchProps): ReactElement {
  const { t } = useTranslation("nodeFlow");
  const listId = useId();

  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [activeTypes, setActiveTypes] = useState<readonly NodeFlowNodeType[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [anchor, setAnchor] = useState<HTMLSpanElement | null>(null);
  const [previous] = useState(() => document.activeElement);

  const results = queryNodes(nodes, query, activeTypes);
  const active = Math.min(activeIndex, Math.max(0, results.length - 1));

  const locate = (result: NodeFlowSearchResult | undefined) => {
    if (!result) return;
    onLocate(result.node.id);
  };

  const resetSelection = () => {
    setActiveIndex(0);
    if (resultsRef.current) resultsRef.current.scrollTop = 0;
  };

  const filterTypes = (next: readonly NodeFlowNodeType[]) => {
    setActiveTypes(next);
    resetSelection();
    inputRef.current?.focus();
  };

  const moveSelection = (direction: 1 | -1) => {
    const next = computeNextIndex(active, direction, results.length);
    setActiveIndex(next);
    document
      .getElementById(`${listId}-option-${next}`)
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.defaultPrevented || isComposingKey(event.nativeEvent)) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveSelection(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveSelection(-1);
        break;
      case "Enter":
        event.preventDefault();
        if (!event.repeat) locate(results[active]);
        break;
      default:
        break;
    }
  };

  const handleEscape = (event: globalThis.KeyboardEvent) => {
    event.preventDefault();
    if (event.repeat) return;
    const step = getSearchEscapeStep({ query, activeTypes });
    if (step === "close") {
      onOpenChange(false);
      return;
    }
    if (step === "clear-query") setQuery("");
    else setActiveTypes([]);
    resetSelection();
    inputRef.current?.focus();
  };

  return (
    <Popover open onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>
        <span ref={setAnchor} className="pointer-events-none absolute top-16 left-1/2 size-0" />
      </PopoverAnchor>
      <PopoverContent
        ref={nodeFlowWheelGuard}
        collisionBoundary={anchor?.closest(".node-flow-canvas")}
        sideOffset={4}
        collisionPadding={10}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          inputRef.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (
            previous instanceof HTMLElement &&
            (document.activeElement === document.body ||
              (event.target instanceof HTMLElement &&
                event.target.contains(document.activeElement)))
          )
            previous.focus({ preventScroll: true });
        }}
        className="nodrag nopan nowheel flex max-h-[min(55dvh,var(--radix-popover-content-available-height))] w-[min(364px,calc(100vw-20px))] flex-col gap-2 rounded-2xl border-border/80 bg-popover/95 p-2.5 shadow-lg backdrop-blur-md motion-reduce:animate-none!"
        style={{ zIndex: 260 }}
        aria-label={t("nodeSearch.title")}
        onEscapeKeyDown={handleEscape}
      >
        <div className="flex items-center gap-2 pl-2">
          <MagnifyingGlassIcon className="size-4 text-muted-foreground" aria-hidden />
          <Input
            ref={inputRef}
            className="h-8 min-w-0 flex-1 rounded-none border-0 bg-transparent p-0 text-[13px] shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 md:text-[13px]"
            role="combobox"
            aria-label={t("nodeSearch.placeholder")}
            aria-expanded={results.length > 0}
            aria-controls={results.length > 0 ? listId : undefined}
            aria-activedescendant={results.length > 0 ? `${listId}-option-${active}` : undefined}
            aria-autocomplete="list"
            placeholder={t("nodeSearch.placeholder")}
            value={query}
            maxLength={200}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setQuery(event.target.value);
              resetSelection();
            }}
            onKeyDown={handleInputKeyDown}
          />
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t("close")}
            onClick={() => onOpenChange(false)}
          >
            <XIcon />
          </Button>
        </div>
        <fieldset className="flex flex-wrap gap-1" aria-label={t("nodeSearch.title")}>
          <button
            type="button"
            className="h-7 rounded-full px-2.5 text-xs text-muted-foreground hover:bg-accent/60 aria-pressed:bg-accent aria-pressed:text-foreground"
            aria-pressed={activeTypes.length === 0}
            onClick={() => filterTypes([])}
          >
            {t("nodeSearch.allTypes")}
          </button>
          {NODE_FLOW_SEARCH_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              className="h-7 rounded-full px-2.5 text-xs text-muted-foreground hover:bg-accent/60 aria-pressed:bg-accent aria-pressed:text-foreground"
              aria-pressed={activeTypes.includes(type)}
              onClick={() => filterTypes(toggleSearchType(activeTypes, type))}
            >
              {t(getNodeFlowSearchTypeLabelKey(type))}
            </button>
          ))}
        </fieldset>
        <div ref={resultsRef} className="min-h-0 overflow-y-auto overscroll-contain">
          <NodeFlowSearchResults
            results={results}
            query={query}
            active={active}
            listId={listId}
            onHover={setActiveIndex}
            onLocate={locate}
          />
        </div>
        <div className="flex justify-between border-t border-border/60 px-2 pt-2 text-[11px] text-muted-foreground">
          <span>{t("nodeSearch.hint")}</span>
          <span aria-live="polite">{t("nodeSearch.resultCount", { count: results.length })}</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
