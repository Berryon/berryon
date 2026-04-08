import { ArrowUp, Sparkle } from "@phosphor-icons/react";
import { motion } from "framer-motion";
import { useTranslation } from "react-i18next";

interface HomePromptPanelProps {
  currentPrompt: string;
  setCurrentPrompt: (value: string) => void;
  isCreating: boolean;
  onCreate: () => void;
}

export function HomePromptPanel({
  currentPrompt,
  setCurrentPrompt,
  isCreating,
  onCreate,
}: HomePromptPanelProps) {
  const { t } = useTranslation("projects");

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* Hero */}
      <div className="mb-6 pt-6 text-center sm:pt-10">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t("home.title")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("home.description")}</p>
      </div>

      {/* Prompt input */}
      <div className="mx-auto max-w-2xl">
        <div className="rounded-2xl border border-border/80 bg-card/90 p-3">
          <div className="relative">
            <textarea
              value={currentPrompt}
              onChange={(e) => setCurrentPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && currentPrompt.trim()) {
                  e.preventDefault();
                  onCreate();
                }
              }}
              placeholder={t("home.promptPlaceholder")}
              rows={3}
              className="w-full resize-none rounded-xl bg-secondary/40 px-4 py-3 pr-12 text-sm leading-7 text-foreground outline-none placeholder:text-muted-foreground/70"
            />
            <button
              type="button"
              onClick={onCreate}
              disabled={!currentPrompt.trim() || isCreating}
              className="absolute bottom-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity disabled:opacity-30"
            >
              {isCreating ? (
                <Sparkle className="h-4 w-4 animate-spin" />
              ) : (
                <ArrowUp className="h-4 w-4" weight="bold" />
              )}
            </button>
          </div>
        </div>

        <p className="mt-2 text-center text-xs text-muted-foreground">{t("home.promptHint")}</p>
      </div>
    </motion.div>
  );
}
