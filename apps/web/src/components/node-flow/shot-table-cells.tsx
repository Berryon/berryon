import { type KeyboardEvent, useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { isComposingKey } from "./ime-keyboard";

export function ShotTextCell({
  value,
  label,
  caption,
  maxLength,
  readOnly = false,
  hint,
  singleLine = false,
  className,
  onCommit,
}: {
  value: string;
  label: string;
  caption?: string;
  maxLength: number;
  readOnly?: boolean;
  hint?: string;
  singleLine?: boolean;
  className?: string;
  onCommit: (value: string) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const saved = useRef(value);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  const typed = useRef(value);
  const fit = useCallback(() => {
    const input = field.current;
    if (!input) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight}px`;
  }, []);
  const save = useCallback(() => {
    if (typed.current === saved.current) return;
    saved.current = typed.current;
    commit.current(typed.current);
  }, []);
  useLayoutEffect(() => {
    const input = field.current;
    if (input && document.activeElement !== input) input.value = value;
    if (document.activeElement !== input) typed.current = value;
    saved.current = value;
    fit();
  }, [value, fit]);
  useEffect(() => {
    const input = field.current;
    if (!input || typeof ResizeObserver === "undefined") return;
    let width = 0;
    const observer = new ResizeObserver(([entry]) => {
      const next = Math.round(entry?.contentRect.width ?? 0);
      if (next === width) return;
      width = next;
      fit();
    });
    observer.observe(input);
    return () => observer.disconnect();
  }, [fit]);
  useEffect(() => save, [save]);
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isComposingKey(event.nativeEvent) || event.key !== "Enter") return;
    if (!singleLine && !event.metaKey && !event.ctrlKey) return;
    event.preventDefault();
    event.currentTarget.blur();
  };
  return (
    <label className={cn("block min-w-0", className)}>
      {caption && (
        <span className="mb-0.5 block px-2 text-[11px] text-muted-foreground md:hidden">
          {caption}
        </span>
      )}
      <textarea
        ref={field}
        rows={1}
        defaultValue={value}
        maxLength={maxLength}
        readOnly={readOnly}
        aria-label={label}
        title={readOnly ? hint : undefined}
        className={cn(
          "block w-full resize-none overflow-hidden rounded-lg bg-transparent px-2 py-1.5 text-[13px] leading-5 text-foreground caret-primary outline-hidden transition-colors",
          readOnly
            ? "cursor-default text-muted-foreground"
            : "hover:bg-accent/60 focus:bg-accent focus:ring-1 focus:ring-ring",
        )}
        onChange={(event) => {
          typed.current = event.target.value;
          fit();
        }}
        onBlur={save}
        onKeyDown={onKeyDown}
      />
    </label>
  );
}
