import { Check, Copy } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { accountCopy } from "../../../marketing/data/locales/account";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

export function CopyPromptButton({
  text,
  label,
  locale,
}: {
  text: string;
  label: string;
  locale: MarketingLocale;
}) {
  const [feedback, setFeedback] = useState<"copied" | "copyFailed" | null>(null);
  const latest = useRef(0);
  const timeout = useRef<number | undefined>(undefined);

  useEffect(() => {
    return () => {
      latest.current++;
      window.clearTimeout(timeout.current);
    };
  }, []);

  async function copy() {
    const attempt = ++latest.current;
    window.clearTimeout(timeout.current);
    setFeedback(null);
    let result: "copied" | "copyFailed";
    try {
      await navigator.clipboard.writeText(text);
      result = "copied";
    } catch {
      result = "copyFailed";
    }
    if (attempt !== latest.current) return;
    setFeedback(result);
    timeout.current = window.setTimeout(() => setFeedback(null), 2400);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" onClick={copy} variant="secondary">
        {feedback === "copied" ? <Check aria-hidden /> : <Copy aria-hidden />}
        {label}
      </Button>
      <output className="text-sm">{feedback && accountCopy[locale][feedback]}</output>
    </span>
  );
}
