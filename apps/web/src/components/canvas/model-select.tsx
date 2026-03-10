import { IMAGE_MODELS, VIDEO_MODELS, useAIStore } from "@/stores/use-ai-store";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function ModelSelect() {
  const { mediaMode, currentModel, setCurrentModel, currentVideoModel, setCurrentVideoModel } =
    useAIStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const isVideo = mediaMode === "video";
  const models = isVideo ? VIDEO_MODELS : IMAGE_MODELS;
  const activeId = isVideo ? currentVideoModel.id : currentModel.id;
  const activeName = isVideo ? currentVideoModel.name : currentModel.name;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs transition-colors ${
          open
            ? "bg-accent text-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        <span className="font-medium">{activeName}</span>
        <ChevronDown className="h-3 w-3" />
      </button>

      {open && (
        <div className="absolute bottom-full right-0 z-50 mb-2 min-w-[160px] overflow-hidden rounded-xl border border-white/10 bg-surface py-1 shadow-xl">
          {models.map((model) => {
            const isActive = model.id === activeId;
            return (
              <button
                type="button"
                key={model.id}
                onClick={() => {
                  if (isVideo) {
                    setCurrentVideoModel(model as (typeof VIDEO_MODELS)[number]);
                  } else {
                    setCurrentModel(model as (typeof IMAGE_MODELS)[number]);
                  }
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors ${
                  isActive
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <div>
                  <div className="font-medium">{model.name}</div>
                  <div className="text-[10px] text-muted-foreground">{model.description}</div>
                </div>
                <span className="ml-3 text-[10px] text-muted-foreground">
                  {model.credits}credits
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
