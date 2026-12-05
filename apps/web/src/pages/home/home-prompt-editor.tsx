import { useCallback, useEffect, useRef, useState } from "react";
import { ComposerSkillChip } from "@/components/canvas/composer-skill-chip";
import { captureException } from "@/lib/sentry";
import { shouldSubmitHomePrompt } from "./home-prompt-panel-utils";
import type { RichHomePromptEditor } from "./rich-home-prompt-editor";

type Skill = { skillId: string; title: string };
export interface HomePromptEditorProps {
  value: string;
  skill: Skill | null;
  disabled: boolean;
  canSubmit: boolean;
  placeholder: string;
  onChange: (text: string) => void;
  onSkillChange: (skill: Skill | null) => void;
  onSubmit: () => void;
}

// Match the inline atom: only the first line of the draft starts after the chip.
function indentFirstLine(chip: HTMLSpanElement | null) {
  const field = chip?.parentElement?.parentElement;
  if (!chip || !field) return;
  const update = () =>
    field.style.setProperty("--skill-indent", `${chip.getBoundingClientRect().width}px`);
  update();
  const observer = new ResizeObserver(update);
  observer.observe(chip);
  return () => {
    observer.disconnect();
    field.style.removeProperty("--skill-indent");
  };
}

export function HomePromptEditor(props: HomePromptEditorProps) {
  const [Editor, setEditor] = useState<typeof RichHomePromptEditor>();
  const [composing, setComposing] = useState(false);
  const mirror = useRef<HTMLDivElement>(null);
  const selection = useRef<[number, number] | null>(null);
  const trackInput = useCallback((input: HTMLTextAreaElement | null) => {
    if (!input) return;
    return () => {
      if (input === document.activeElement) {
        selection.current =
          input.selectionDirection === "backward"
            ? [input.selectionEnd, input.selectionStart]
            : [input.selectionStart, input.selectionEnd];
      }
    };
  }, []);
  const takeSelection = useCallback(() => {
    const range = selection.current;
    selection.current = null;
    return range;
  }, []);

  useEffect(() => {
    let active = true;
    import("./rich-home-prompt-editor").then(({ RichHomePromptEditor }) => {
      if (active) setEditor(() => RichHomePromptEditor);
    }, captureException);
    return () => {
      active = false;
    };
  }, []);

  if (Editor && !composing) return <Editor {...props} takeSelection={takeSelection} />;

  return (
    <div className="relative min-w-0 flex-1">
      {/* Measure the same inline chip and wrapped lines as the rich editor. */}
      <div
        ref={mirror}
        className="pointer-events-none relative z-1 min-h-[64px] max-h-64 overflow-hidden text-base leading-8 wrap-break-word whitespace-break-spaces [font-variant-ligatures:none]"
      >
        {props.skill && (
          <span
            ref={indentFirstLine}
            className="pointer-events-auto inline-block pr-1 pl-0.5 align-middle whitespace-normal"
          >
            <ComposerSkillChip skill={props.skill} onRemove={() => props.onSkillChange(null)} />
          </span>
        )}
        <span aria-hidden="true" className="invisible">
          {props.value}
        </span>
      </div>
      <textarea
        ref={trackInput}
        data-home-prompt-input="true"
        aria-label={props.placeholder}
        placeholder={props.skill ? "" : props.placeholder}
        className="absolute inset-0 h-full w-full resize-none indent-[var(--skill-indent,0px)] bg-transparent text-base leading-8 outline-hidden placeholder:text-muted-foreground/70 [font-variant-ligatures:none]"
        rows={2}
        disabled={props.disabled}
        value={props.value}
        onChange={(event) => props.onChange(event.currentTarget.value)}
        onScroll={(event) => {
          if (mirror.current) mirror.current.scrollTop = event.currentTarget.scrollTop;
        }}
        onCompositionStart={() => setComposing(true)}
        onCompositionEnd={() => setComposing(false)}
        onKeyDown={(event) => {
          if (!shouldSubmitHomePrompt(event.nativeEvent, props.canSubmit)) return;
          event.preventDefault();
          props.onSubmit();
        }}
      />
    </div>
  );
}
