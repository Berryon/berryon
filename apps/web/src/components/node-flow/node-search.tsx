import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { NodeFlowNode } from "@repo/shared";
import {
  type KeyboardEvent,
  type ReactElement,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogOverlay, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
import { isComposingKey } from "./ime-keyboard";
import { NodeFlowSearchResults } from "./node-search-results";
import { FlowIcon } from "./reference-icons";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./node-search.css";

export interface NodeFlowSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nodes: readonly NodeFlowNode[];
  onLocate: (nodeId: string) => void;
}

/**
 * Centered node search overlay for the /flows canvas.
 *
 * The component is only mounted by its owner while `open` is true; closed renders stay `null`.
 * Layered Escape clears the query, then the type filter, and only then closes the overlay.
 */
export function NodeFlowSearch(props: NodeFlowSearchProps): ReactElement | null {
  if (!props.open) return null;
  return <NodeFlowSearchDialog {...props} />;
}

function NodeFlowSearchDialog({
  onOpenChange,
  nodes,
  onLocate,
}: NodeFlowSearchProps): ReactElement {
  const { t } = useTranslation("nodeFlow");
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const [overlay, setOverlay] = useState<HTMLDivElement | null>(null);
  const [query, setQuery] = useState("");
  const [activeTypes, setActiveTypes] = useState<readonly NodeFlowNodeType[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  useLayoutEffect(() => {
    const contentCleanup = nodeFlowWheelGuard(content);
    const overlayCleanup = nodeFlowWheelGuard(overlay);
    return () => {
      contentCleanup?.();
      overlayCleanup?.();
    };
  }, [content, overlay]);

  const results = queryNodes(nodes, query, activeTypes);
  const active = Math.min(activeIndex, Math.max(0, results.length - 1));

  const locate = (result: NodeFlowSearchResult | undefined) => {
    if (!result) return;
    onLocate(result.node.id);
    onOpenChange(false);
  };

  const filterTypes = (next: readonly NodeFlowNodeType[]) => {
    setActiveTypes(next);
    setActiveIndex(0);
    inputRef.current?.focus();
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.defaultPrevented || isComposingKey(event.nativeEvent)) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex(computeNextIndex(active, 1, results.length));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex(computeNextIndex(active, -1, results.length));
        break;
      case "Enter":
        event.preventDefault();
        locate(results[active]);
        break;
      default:
        break;
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onOpenChange(false);
      }}
    >
      <DialogPortal>
        <DialogOverlay
          ref={setOverlay}
          className="nf-node-search-overlay bg-black/35 backdrop-blur-none dark:bg-black/35"
          style={{ zIndex: 399 }}
        />
        <DialogPrimitive.Content
          ref={setContent}
          className="nf-node-search fixed left-[50%] top-[50%] z-50 flex max-h-[min(72vh,560px)] w-[min(560px,calc(100vw-32px))] max-w-none translate-x-[-50%] translate-y-[-50%] flex-col gap-0 overflow-hidden rounded-2xl border border-white/10 bg-[#2f2f2f] p-0 text-white shadow-[0_24px_80px_rgb(0_0_0/0.55),inset_0_0.5px_0_rgb(255_255_255/0.16)]"
          style={{ zIndex: 400 }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            inputRef.current?.focus();
          }}
          onEscapeKeyDown={(event) => {
            if (isComposingKey(event)) return;
            const step = getSearchEscapeStep({ query, activeTypes });
            if (step === "close") return;
            event.preventDefault();
            if (step === "clear-query") setQuery("");
            else setActiveTypes([]);
            setActiveIndex(0);
            inputRef.current?.focus();
          }}
        >
          <DialogTitle className="sr-only">{t("nodeSearch.title")}</DialogTitle>
          <div className="nf-node-search-header">
            <span className="nf-node-search-glyph" aria-hidden="true">
              <FlowIcon name="node-search" />
            </span>
            <Input
              ref={inputRef}
              className="nf-node-search-input h-6 min-w-0 flex-1 rounded-none border-0 bg-transparent px-0 py-0 text-sm text-white shadow-none placeholder:text-white/35 focus-visible:ring-0 focus-visible:ring-offset-0 md:text-sm"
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
                setActiveIndex(0);
              }}
              onKeyDown={handleInputKeyDown}
            />
          </div>
          <fieldset className="nf-node-search-filters" aria-label={t("nodeSearch.title")}>
            <button
              type="button"
              className="nf-node-search-chip"
              aria-pressed={activeTypes.length === 0}
              onClick={() => filterTypes([])}
            >
              {t("nodeSearch.allTypes")}
            </button>
            {NODE_FLOW_SEARCH_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                className="nf-node-search-chip"
                aria-pressed={activeTypes.includes(type)}
                onClick={() => filterTypes(toggleSearchType(activeTypes, type))}
              >
                {t(getNodeFlowSearchTypeLabelKey(type))}
              </button>
            ))}
          </fieldset>
          <div className="nf-node-search-results">
            <NodeFlowSearchResults
              results={results}
              query={query}
              active={active}
              listId={listId}
              onHover={setActiveIndex}
              onLocate={locate}
            />
          </div>
          <div className="nf-node-search-footer">
            <span>{t("nodeSearch.hint")}</span>
            <span aria-live="polite">{t("nodeSearch.resultCount", { count: results.length })}</span>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
