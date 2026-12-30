import { ChatCircleIcon } from "@phosphor-icons/react";
import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { isComposingKey } from "@/lib/ime-keyboard";

const FORM_WIDTH = 272;

export function ReviewCommentsButton({
  count,
  pressed,
  onClick,
}: {
  count: number;
  pressed?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation("review");
  return (
    <Button
      variant="outline"
      size="sm"
      className="h-10 rounded-full bg-popover/75 px-3 backdrop-blur-md"
      title={t("comments")}
      aria-label={t("commentsCount", { count })}
      aria-pressed={pressed}
      data-review-comments-toggle
      onClick={onClick}
    >
      <ChatCircleIcon />
      {count > 0 && count}
    </Button>
  );
}

export function ReviewPin({
  number,
  title,
  style,
  onClick,
}: {
  number: number;
  title: string;
  style: CSSProperties;
  onClick: () => void;
}) {
  const { t } = useTranslation("review");
  return (
    <Button
      size="icon"
      variant="secondary"
      className="pointer-events-auto absolute size-7 rounded-full border border-border shadow-sm"
      style={style}
      title={title}
      aria-label={t("openThread", { count: number })}
      onClick={onClick}
    >
      {number}
    </Button>
  );
}

export function InlineCommentForm({
  screen,
  body,
  onBodyChange,
  canSend,
  busy,
  readOnly = busy,
  notice,
  sendLabel,
  onSend,
  onClose,
}: {
  screen: { x: number; y: number };
  body: string;
  onBodyChange: (body: string) => void;
  canSend: boolean;
  busy: boolean;
  readOnly?: boolean;
  notice?: { text: string; tone: "status" | "error" };
  sendLabel?: string;
  onSend: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("canvas");
  const left = Math.max(8, Math.min(screen.x + 14, window.innerWidth - FORM_WIDTH - 8));
  const top = Math.max(8, Math.min(screen.y - 18, window.innerHeight - 180));
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none fixed z-151 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-primary shadow"
        style={{ left: screen.x, top: screen.y }}
      />
      <form
        aria-label={t("workspaceDrawers.comments.composerLabel")}
        className="fixed z-151 space-y-2 rounded-[14px] border border-border/80 bg-popover/95 p-2.5 shadow-2xl backdrop-blur-xl"
        style={{ left, top, width: FORM_WIDTH }}
        onSubmit={(event) => {
          event.preventDefault();
          onSend();
        }}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <Textarea
          autoFocus
          aria-label={t("workspaceDrawers.comments.composerLabel")}
          maxLength={5000}
          value={body}
          readOnly={readOnly}
          placeholder={t("workspaceDrawers.comments.composerPlaceholder")}
          className="min-h-16 resize-none text-[13px]"
          onFocus={({ target }) =>
            target.setSelectionRange(target.value.length, target.value.length)
          }
          onChange={(event) => onBodyChange(event.target.value)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (isComposingKey(event.nativeEvent)) return;
            if (event.key === "Escape") onClose();
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) onSend();
          }}
        />
        {notice?.tone === "status" ? (
          <p role="status" className="text-xs text-muted-foreground">
            {notice.text}
          </p>
        ) : notice ? (
          <p role="alert" className="text-[11px] text-destructive">
            {notice.text}
          </p>
        ) : null}
        <div className="flex justify-end gap-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={onClose}>
            {t("workspaceDrawers.comments.cancel")}
          </Button>
          <Button type="submit" size="sm" disabled={!canSend || busy || !body.trim()}>
            {sendLabel ?? t("workspaceDrawers.comments.send")}
          </Button>
        </div>
      </form>
    </>
  );
}
