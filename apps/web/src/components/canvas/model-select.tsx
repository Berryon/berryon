import { getModelIcon } from "@/lib/model-icons";
import { IMAGE_MODELS, VIDEO_MODELS, useAIStore } from "@/stores/use-ai-store";
import { CaretDownIcon } from "@phosphor-icons/react";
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
  const activeModel = isVideo ? currentVideoModel : currentModel;
  const activeIcon = getModelIcon(activeModel.id, activeModel.provider);
  const ActiveIcon = activeIcon.Color;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition-colors ${
          open
            ? "bg-accent text-foreground"
            : "text-muted-foreground hover:bg-muted hover:text-foreground"
        }`}
      >
        <ActiveIcon size={14} />
        <span className="font-medium">{activeModel.name}</span>
        <CaretDownIcon className="h-3 w-3" />
      </button>

      {open && (
        <div className="absolute bottom-full right-0 z-50 mb-2 min-w-[180px] overflow-hidden rounded-xl border border-white/10 bg-surface py-1 shadow-xl">
          {models.map((model) => {
            const isActive = model.id === activeModel.id;
            const icon = getModelIcon(model.id, model.provider);
            const Icon = icon.Color;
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
                className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors ${
                  isActive
                    ? "bg-muted font-medium text-foreground"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                <Icon size={16} className="shrink-0" />
                <div className="flex-1">
                  <div className="font-medium">{model.name}</div>
                  <div className="text-[10px] text-muted-foreground">{model.description}</div>
                </div>
                <span className="ml-2 text-[10px] text-muted-foreground">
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
