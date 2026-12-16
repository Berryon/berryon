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
import { FlowIcon } from "./flow-icons";
import { isComposingKey } from "./ime-keyboard";
import { NodeFlowSearchResults } from "./node-search-results";
import { nodeFlowWheelGuard } from "./wheel-guard";
import "./node-search.css";

export interface NodeFlowSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nodes: readonly NodeFlowNode[];
  onLocate: (nodeId: string) => void;
}

/**
 * Node search, docked on the left next to the rail like the other rail panels.
 *
 * Mounted only while `open` is true so each opening starts empty. Layered Escape clears the
 * query, then the type filter, and only then closes the panel. Locating a result keeps the panel
 * open so several nodes can be visited in a row.
 */
export function NodeFlowSearch(props: NodeFlowSearchProps): ReactElement | null {
  if (!props.open) return null;
  return <NodeFlowSearchPanel {...props} />;
}

function NodeFlowSearchPanel({ onOpenChange, nodes, onLocate }: NodeFlowSearchProps): ReactElement {
  const { t } = useTranslation("nodeFlow");
  const listId = useId();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [activeTypes, setActiveTypes] = useState<readonly NodeFlowNodeType[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  useLayoutEffect(() => {
    inputRef.current?.focus();
  }, []);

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
        locate(results[active]);
        break;
      default:
        break;
    }
  };

  const handlePanelKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (
      event.key !== "Escape" ||
      event.repeat ||
      event.defaultPrevented ||
      isComposingKey(event.nativeEvent)
    )
      return;
    event.preventDefault();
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
    <aside
      ref={nodeFlowWheelGuard}
      className="nf-node-search nodrag nopan nowheel"
      data-left-panel="search"
      data-canvas-shortcuts="off"
      aria-labelledby={titleId}
      onKeyDown={handlePanelKeyDown}
    >
      <header className="nf-node-search-title">
        <h2 id={titleId}>{t("nodeSearch.title")}</h2>
        <button
          type="button"
          className="nf-node-search-close"
          aria-label={t("close")}
          onClick={() => onOpenChange(false)}
        >
          <FlowIcon name="shortcut-close" />
        </button>
      </header>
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
            resetSelection();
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
      <div ref={resultsRef} className="nf-node-search-results">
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
    </aside>
  );
}
