import { useEffect, useRef } from "react";
import { isComposingKey } from "@/lib/ime-keyboard";

/** One mounted input represents one edit. Returning focus can synchronously fire blur. */
export function InlineRenameInput({
  name,
  label,
  maxLength,
  className,
  onRename,
  onDone,
}: {
  name: string;
  label: string;
  maxLength: number;
  className: string;
  onRename?: (value: string) => void;
  onDone: (reason: "keyboard" | "blur") => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const finished = useRef(false);
  useEffect(() => {
    input.current?.focus();
    input.current?.select();
  }, []);
  function finish(save: boolean, reason: "keyboard" | "blur") {
    if (finished.current) return;
    finished.current = true;
    const value = input.current?.value.trim();
    if (save && value && value !== name) onRename?.(value);
    onDone(reason);
  }
  return (
    <input
      ref={input}
      type="text"
      data-inline-rename-input=""
      aria-label={label}
      maxLength={maxLength}
      className={className}
      defaultValue={name}
      onClick={(event) => event.stopPropagation()}
      onBlur={() => finish(true, "blur")}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (isComposingKey(event.nativeEvent)) return;
        if (event.defaultPrevented && event.key !== "Escape") return;
        if (event.key !== "Enter" && event.key !== "Escape") return;
        event.preventDefault();
        finish(event.key === "Enter", "keyboard");
      }}
    />
  );
}
