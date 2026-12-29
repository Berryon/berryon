import { Image, MagnifyingGlassIcon } from "@phosphor-icons/react";
import {
  type ComponentProps,
  forwardRef,
  type ReactNode,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { OptimizedCdnImage } from "@/components/common/optimized-cdn-image";
import { useBrokenMedia } from "@/hooks/use-broken-media";
import type { MentionItem } from "@/hooks/use-mention-items";

export type MentionCategory = "reference" | "project" | "assets";

export interface CategorizedMentionItem extends MentionItem {
  category?: MentionCategory;
  sourceUrl?: string;
  kindLabel?: string;
  kindIcon?: ReactNode;
}

export interface MentionListRef {
  onKeyDown: (props: { event: KeyboardEvent }) => boolean;
}

interface MentionListProps {
  items: CategorizedMentionItem[];
  command: (item: CategorizedMentionItem) => void;
}

export const mentionListClass =
  "flex w-64 flex-col overflow-hidden rounded-lg border border-border/80 bg-popover/95 shadow-lg backdrop-blur-md";

export const MentionListSearch = forwardRef<HTMLInputElement, ComponentProps<"input">>(
  function MentionListSearch(props, ref) {
    return (
      <div className="border-b border-border/70 p-1.5">
        <div className="flex items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1">
          <MagnifyingGlassIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <input
            ref={ref}
            type="text"
            className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-hidden placeholder:text-muted-foreground"
            {...props}
          />
        </div>
      </div>
    );
  },
);

export function MentionListHeading({ children }: { children: ReactNode }) {
  return (
    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
      {children}
    </div>
  );
}

export const mentionListRowClass = (selected: boolean) =>
  `flex w-full items-center gap-2.5 px-2.5 py-1.5 text-left text-sm transition-colors ${
    selected ? "bg-accent/60 text-foreground" : "text-foreground hover:bg-accent/40"
  }`;

export function MentionListThumbnail({
  src,
  alt = "",
  icon = <Image className="h-4 w-4 text-muted-foreground" />,
}: {
  src?: string | null;
  alt?: string;
  icon?: ReactNode;
}) {
  const picture = useBrokenMedia(src);
  if (picture.src)
    return (
      <OptimizedCdnImage
        src={picture.src}
        onError={picture.onError}
        preset="thumb"
        alt={alt}
        className="h-6 w-6 shrink-0 rounded object-cover"
        loading="lazy"
        decoding="async"
      />
    );
  return (
    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-muted">{icon}</div>
  );
}

const CATEGORY_ORDER: readonly MentionCategory[] = ["reference", "project", "assets"];

export const MentionList = forwardRef<MentionListRef, MentionListProps>(
  ({ items, command }, ref) => {
    const { t } = useTranslation("canvas");
    const [selectedIndex, setSelectedIndex] = useState(0);
    const [search, setSearch] = useState("");

    const filteredItems = useMemo(() => {
      const query = search.trim().toLowerCase();
      if (!query) return items;
      return items.filter((item) => item.name.toLowerCase().includes(query));
    }, [items, search]);

    const grouped = useMemo(() => {
      const buckets: Record<MentionCategory, CategorizedMentionItem[]> = {
        reference: [],
        project: [],
        assets: [],
      };
      for (const item of filteredItems) {
        const category = item.category ?? "reference";
        buckets[category].push(item);
      }
      return CATEGORY_ORDER.map((category) => ({
        category,
        items: buckets[category],
      })).filter((group) => group.items.length > 0);
    }, [filteredItems]);

    const orderedItems = useMemo(() => grouped.flatMap((group) => group.items), [grouped]);

    // biome-ignore lint/correctness/useExhaustiveDependencies: items/search triggers intentional reset
    useEffect(() => {
      setSelectedIndex(0);
    }, [items, search]);

    const selectItem = useCallback(
      (index: number) => {
        const item = orderedItems[index];
        if (item) command(item);
      },
      [orderedItems, command],
    );

    const handleNavigationKey = useCallback(
      (event: { key: string; preventDefault?: () => void }) => {
        if (orderedItems.length === 0) return false;
        if (event.key === "ArrowUp") {
          event.preventDefault?.();
          setSelectedIndex((prev) => (prev + orderedItems.length - 1) % orderedItems.length);
          return true;
        }
        if (event.key === "ArrowDown") {
          event.preventDefault?.();
          setSelectedIndex((prev) => (prev + 1) % orderedItems.length);
          return true;
        }
        if (event.key === "Enter") {
          event.preventDefault?.();
          selectItem(selectedIndex);
          return true;
        }
        return false;
      },
      [orderedItems.length, selectItem, selectedIndex],
    );

    useImperativeHandle(ref, () => ({
      onKeyDown: ({ event }: { event: KeyboardEvent }) => handleNavigationKey(event),
    }));

    if (items.length === 0) {
      return (
        <div
          className="rounded-lg border border-border/80 bg-popover/95 px-3 py-2 shadow-lg backdrop-blur-md"
          style={{ overscrollBehavior: "contain" }}
        >
          <p className="text-xs text-muted-foreground">{t("unifiedBar.mentionNoResults")}</p>
        </div>
      );
    }

    let flatIndex = 0;

    return (
      <div
        className={mentionListClass}
        style={{ overscrollBehavior: "contain" }}
        onWheel={(e) => {
          if (Math.abs(e.deltaX) > 0) e.preventDefault();
        }}
      >
        <MentionListSearch
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            handleNavigationKey(event);
          }}
          placeholder={t("shortcutsMenus.searchMentions")}
          aria-label={t("shortcutsMenus.searchMentions")}
        />

        <div className="max-h-[240px] overflow-y-auto py-1">
          {orderedItems.length === 0 ? (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              {t("unifiedBar.mentionNoResults")}
            </p>
          ) : (
            grouped.map((group) => (
              <div key={group.category} className="pb-1 last:pb-0">
                <MentionListHeading>
                  {t(`shortcutsMenus.mentionCategories.${group.category}`)}
                </MentionListHeading>
                {group.items.map((item) => {
                  const itemIndex = flatIndex++;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={mentionListRowClass(itemIndex === selectedIndex)}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => selectItem(itemIndex)}
                      onMouseEnter={() => setSelectedIndex(itemIndex)}
                    >
                      <MentionListThumbnail
                        src={item.thumbnailUrl}
                        alt={item.name}
                        icon={item.kindIcon}
                      />
                      <span className="min-w-0 flex-1 truncate">{item.name}</span>
                      {item.kindLabel ? (
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {item.kindLabel}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    );
  },
);

MentionList.displayName = "MentionList";
