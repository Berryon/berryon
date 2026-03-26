import { ArrowUp, Sparkle } from "@phosphor-icons/react";
import { motion } from "framer-motion";

interface HomePromptPanelProps {
  language: "zh-CN" | "en";
  title: string;
  description: string;
  currentPrompt: string;
  setCurrentPrompt: (value: string) => void;
  isCreating: boolean;
  onCreate: () => void;
}

export function HomePromptPanel({
  language,
  title,
  description,
  currentPrompt,
  setCurrentPrompt,
  isCreating,
  onCreate,
}: HomePromptPanelProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      {/* Hero */}
      <div className="mb-6 pt-6 text-center sm:pt-10">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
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
              placeholder={
                language === "zh-CN"
                  ? "描述你想创作的画面..."
                  : "Describe what you want to create..."
              }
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

        <p className="mt-2 text-center text-xs text-muted-foreground">
          {language === "zh-CN"
            ? "按 Enter 创建项目并开始生成，Shift + Enter 换行"
            : "Press Enter to create and generate, Shift + Enter for new line"}
        </p>
      </div>
    </motion.div>
  );
}
