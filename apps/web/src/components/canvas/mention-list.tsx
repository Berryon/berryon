import { CdnImage } from "@/components/common/cdn-image";
import type { MentionItem } from "@/hooks/use-mention-items";
import { Image, UserCircle } from "@phosphor-icons/react";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from "react";
import { useTranslation } from "react-i18next";

export interface MentionListRef {
  onKeyDown: (props: { event: KeyboardEvent }) => boolean;
}

interface MentionListProps {
  items: MentionItem[];
  command: (item: MentionItem) => void;
}

export const MentionList = forwardRef<MentionListRef, MentionListProps>(
  ({ items, command }, ref) => {
    const { t } = useTranslation("canvas");
    const [selectedIndex, setSelectedIndex] = useState(0);

    // Reset selection index whenever the suggestion list changes
    // biome-ignore lint/correctness/useExhaustiveDependencies: items triggers intentional reset
    useEffect(() => {
      setSelectedIndex(0);
    }, [items]);

    const selectItem = useCallback(
      (index: number) => {
        const item = items[index];
        if (item) command(item);
      },
      [items, command],
    );

    useImperativeHandle(ref, () => ({
      onKeyDown: ({ event }: { event: KeyboardEvent }) => {
        if (event.key === "ArrowUp") {
          setSelectedIndex((prev) => (prev + items.length - 1) % items.length);
          return true;
        }
        if (event.key === "ArrowDown") {
          setSelectedIndex((prev) => (prev + 1) % items.length);
          return true;
        }
        if (event.key === "Enter") {
          selectItem(selectedIndex);
          return true;
        }
        return false;
      },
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

    return (
      <div
        className="max-h-[200px] overflow-y-auto rounded-lg border border-border/80 bg-popover/95 shadow-lg backdrop-blur-md"
        style={{ overscrollBehavior: "contain", minWidth: 200 }}
        onWheel={(e) => {
          // Prevent macOS swipe-back navigation
          if (Math.abs(e.deltaX) > 0) e.preventDefault();
        }}
      >
        {items.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={`flex w-full items-center gap-2.5 px-2.5 py-1.5 text-left text-sm transition-colors ${
              index === selectedIndex
                ? "bg-accent/60 text-foreground"
                : "text-foreground hover:bg-accent/40"
            }`}
            onClick={() => selectItem(index)}
            onMouseEnter={() => setSelectedIndex(index)}
          >
            {/* Thumbnail */}
            {item.thumbnailUrl ? (
              <CdnImage
                src={item.thumbnailUrl}
                alt={item.name}
                className="h-6 w-6 shrink-0 rounded object-cover"
              />
            ) : (
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-muted">
                {item.type === "character" ? (
                  <UserCircle className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Image className="h-4 w-4 text-muted-foreground" />
                )}
              </div>
            )}

            {/* Name */}
            <span className="min-w-0 flex-1 truncate">{item.name}</span>

            {/* Type badge */}
            <span className="shrink-0 text-[10px] text-muted-foreground">
              {item.type === "character"
                ? t("unifiedBar.mentionCharacter")
                : t("unifiedBar.mentionImage")}
            </span>
          </button>
        ))}
      </div>
    );
  },
);

MentionList.displayName = "MentionList";
