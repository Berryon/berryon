import { UserIcon } from "@phosphor-icons/react";
import { type ReactNode, useId } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import type { MentionRow } from "./mention-library-model";
import { FlowIcon } from "./reference-icons";
import "./mention-library.css";

/** Source vendor-packages yP/bP/EP: an empty actual folder, with its hinged front. */
function MentionFolderIcon() {
  const id = useId();
  return (
    <span className="nf-mention-folder-icon" aria-hidden>
      <svg className="nf-mention-folder-back" viewBox="0 0 24 16" fill="none" aria-hidden="true">
        <defs>
          <linearGradient
            id={`${id}-back`}
            x1="12"
            y1="0"
            x2="12"
            y2="5.25"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0.3" stopColor="#A6A6A6" />
            <stop offset="1" stopColor="#737373" />
          </linearGradient>
        </defs>
        <path
          d="M1.90714 0C0.853857 0 0 0.853857 0 1.90714V15.25H24V3.83571C24 2.77059 23.1366 1.90714 22.0714 1.90714H11.1L10.4306 1.86058C10.0631 1.83501 9.71068 1.70474 9.4149 1.48517L8.09689 0.506737C7.65362 0.177671 7.11621 0 6.56415 0H1.90714Z"
          fill={`url(#${id}-back)`}
        />
      </svg>
      <span className="nf-mention-folder-front">
        <svg viewBox="0 0 24 16" fill="none" aria-hidden="true">
          <defs>
            <radialGradient
              id={`${id}-front`}
              cx="0"
              cy="0"
              r="1"
              gradientUnits="userSpaceOnUse"
              gradientTransform="translate(12 8) scale(12 16.4102)"
            >
              <stop stopColor="#D9D9D9" />
              <stop offset="1" stopColor="#8C8C8C" />
            </radialGradient>
          </defs>
          <rect width="24" height="16" rx="2" fill={`url(#${id}-front)`} />
        </svg>
      </span>
    </span>
  );
}

function AssetTitle({ title, query }: { title: string; query: string }) {
  const start = title.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  if (!query || start < 0) return title;
  return (
    <>
      {title.slice(0, start)}
      <span className="nf-mention-match">{title.slice(start, start + query.length)}</span>
      {title.slice(start + query.length)}
    </>
  );
}

export function MentionLibraryRow({
  row,
  id,
  selected,
  disabled,
  query,
  shortcut,
  onActive,
  onSelect,
}: {
  row: MentionRow;
  id: string;
  selected: boolean;
  disabled: boolean;
  query: string;
  shortcut?: number | null;
  onActive: () => void;
  onSelect: () => void;
}) {
  const { t } = useTranslation("nodeFlow");
  if (row.kind === "back") {
    return (
      <div className="nf-mention-folder-heading">
        <Button
          id={id}
          type="button"
          variant="ghost"
          role="option"
          aria-selected={selected}
          aria-label={t("promptEditor.library.backToFolders", { name: row.folder.name })}
          title={t("promptEditor.library.back")}
          className="nf-mention-folder-back-button"
          tabIndex={-1}
          disabled={disabled}
          onPointerMove={onActive}
          onMouseDown={(event) => event.preventDefault()}
          onClick={onSelect}
        >
          <FlowIcon name="mention-folder-back" />
        </Button>
        <span title={row.folder.name}>{row.folder.name}</span>
        {shortcut && (
          <kbd className="nf-mention-shortcut" aria-hidden>
            {shortcut}
          </kbd>
        )}
      </div>
    );
  }
  let content: ReactNode;
  let className = "nf-mention-row";
  switch (row.kind) {
    case "linked":
      content = (
        <>
          <span className="nf-mention-thumbnail">
            <CdnImage src={row.reference.media?.url} alt="" draggable={false} />
          </span>
          <span className="nf-mention-title">
            {row.reference.title || t("promptEditor.referenceLabel")}
          </span>
          <span className="nf-mention-number">#{row.reference.number}</span>
          <FlowIcon className="nf-mention-kind" name="node-image" />
        </>
      );
      break;
    case "folder":
      className += " nf-mention-folder-row";
      content = (
        <>
          <MentionFolderIcon />
          <span className="nf-mention-title">{row.folder.name}</span>
          <FlowIcon className="nf-mention-folder-chevron" name="chevron-right" />
        </>
      );
      break;
    case "asset":
      className += " nf-mention-asset-row";
      content = (
        <>
          <span className="nf-mention-thumbnail">
            <CdnImage
              src={row.asset.part.previewUrl || row.asset.part.media.url}
              alt=""
              draggable={false}
              loading="lazy"
            />
          </span>
          <span className="nf-mention-asset-copy">
            <span className="nf-mention-asset-title">
              <AssetTitle title={row.asset.part.title} query={query} />
            </span>
            {row.path && <span className="nf-mention-asset-path">{row.path}</span>}
          </span>
          <FlowIcon className="nf-mention-kind" name="node-image" />
        </>
      );
      break;
    case "subject":
      className += " nf-mention-subject-row";
      content = (
        <>
          <span className="nf-mention-thumbnail nf-mention-subject-cover">
            {row.parts[0] && (
              <CdnImage
                src={row.parts[0].previewUrl || row.parts[0].media.url}
                alt=""
                draggable={false}
                loading="lazy"
              />
            )}
            <span className="nf-mention-subject-badge" aria-hidden>
              <UserIcon />
            </span>
          </span>
          <span className="nf-mention-asset-copy">
            <span className="nf-mention-asset-title">
              <AssetTitle title={row.subject.name} query={query} />
            </span>
            {row.subject.description ? (
              <span className="nf-mention-asset-path">
                <AssetTitle title={row.subject.description} query={query} />
              </span>
            ) : null}
          </span>
          <span className="nf-mention-subject-parts" aria-hidden>
            {row.parts.slice(1).map((part) => (
              <CdnImage
                key={part.assetId}
                src={part.previewUrl || part.media.url}
                alt=""
                draggable={false}
                loading="lazy"
              />
            ))}
          </span>
        </>
      );
      break;
    case "more":
      className += " nf-mention-more-row";
      content = (
        <>
          <FlowIcon name="chevron-down" />
          <span>{t("promptEditor.library.more", { count: row.count })}</span>
        </>
      );
      break;
  }
  return (
    <Button
      id={id}
      type="button"
      variant="ghost"
      role="option"
      aria-selected={selected}
      tabIndex={-1}
      disabled={disabled}
      className={className}
      onPointerMove={onActive}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onSelect}
    >
      {content}
      {shortcut && (
        <kbd className="nf-mention-shortcut" aria-hidden>
          {shortcut}
        </kbd>
      )}
    </Button>
  );
}

export function MentionLibraryStatus() {
  const { t } = useTranslation("nodeFlow");
  return (
    <div className="nf-mention-library-status" role="status">
      {t("promptEditor.library.empty")}
    </div>
  );
}

/** Source lNe / x6: three single-line search rows or dual-line folder rows. */
export function MentionLibrarySkeleton({ variant }: { variant: "single" | "folder" }) {
  return (
    <div className="nf-mention-skeletons" data-variant={variant} aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <div className="nf-mention-skeleton-row" key={row}>
          <span className="nf-mention-skeleton-leading" />
          <span className="nf-mention-skeleton-copy">
            <span className="nf-mention-skeleton-title" />
            {variant === "folder" && <span className="nf-mention-skeleton-subtitle" />}
          </span>
          <span className="nf-mention-skeleton-trailing" />
        </div>
      ))}
    </div>
  );
}
