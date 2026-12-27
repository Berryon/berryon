import {
  ArrowElbowDownLeftIcon,
  CaretDownIcon,
  CheckIcon,
  MagnifyingGlassIcon,
  PuzzlePieceIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { AgentSkillCatalogEntry } from "@repo/shared";
import { Fragment, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useSkillCatalog } from "@/hooks/use-skill-catalog";
import { normalizeLanguage } from "@/i18n/language";
import { isComposingKey } from "@/lib/ime-keyboard";
import { skillPreviewMedia } from "@/lib/skill-preview-media";
import { cn } from "@/lib/utils";
import { homeSkills } from "@/pages/home/home-skills";
import { posterStyles } from "@/site/data/poster-styles";
import type { ComposerSkillAttrs } from "./chat-composer-skill-node";
import {
  initialPreviewSkillId,
  previewSkill,
  type SkillPickerRowTone,
  skillPickerRowTone,
  skillShownInPreview,
} from "./skill-picker-state";

const isPoster = (skill: AgentSkillCatalogEntry) =>
  posterStyles.some((item) => item.id === skill.id);

const EMPTY_SKILLS: AgentSkillCatalogEntry[] = [];

const SKILL_ROW_CLASS: Record<SkillPickerRowTone, string> = {
  idle: "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
  preview: "bg-accent text-foreground",
  selected: "bg-muted font-medium text-foreground",
  "selected-preview": "bg-accent font-medium text-foreground",
};

export function SkillPicker({
  committedSkillId = null,
  disabled = false,
  open: controlledOpen,
  onOpenChange,
  onEscape,
  hideTrigger = false,
  anchorRef,
  onSelect,
}: {
  committedSkillId?: string | null;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onEscape?: () => void;
  hideTrigger?: boolean;
  anchorRef?: RefObject<HTMLElement | null>;
  onSelect: (skill: ComposerSkillAttrs) => void;
}) {
  const { t } = useTranslation("canvas");
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;
  const setOpen = (nextOpen: boolean) => {
    if (!isControlled) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };

  const { data: skills = EMPTY_SKILLS, isLoading: loading } = useSkillCatalog(open);
  const [previewSkillId, setPreviewSkillId] = useState<string>();
  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setSearch("");
      setPreviewSkillId(undefined);
    }
  }, [open]);

  // The search box only mounts once the catalog loads, so the first open (e.g. typing "/")
  // cannot focus it from onOpenAutoFocus; focus it as soon as it appears.
  const searchReady = open && !loading && skills.length > 0;
  useEffect(() => {
    if (searchReady) searchInputRef.current?.focus();
  }, [searchReady]);

  const filteredSkills = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matches = skills.filter((skill) => {
      if (!query) return true;
      const title = t(`agent.skills.${skill.id}`, { defaultValue: skill.title });
      const description = t(`agent.skills.${skill.id}Description`, {
        defaultValue: skill.description,
      });
      return (
        title.toLowerCase().includes(query) ||
        skill.title.toLowerCase().includes(query) ||
        skill.id.toLowerCase().includes(query) ||
        description.toLowerCase().includes(query)
      );
    });
    return [...matches.filter(isPoster), ...matches.filter((skill) => !isPoster(skill))];
  }, [search, skills, t]);

  useEffect(() => {
    if (!open) return;
    setPreviewSkillId((current) =>
      initialPreviewSkillId(
        filteredSkills.map((skill) => skill.id),
        committedSkillId,
        current,
      ),
    );
  }, [committedSkillId, filteredSkills, open]);

  const shownSkill = skillShownInPreview(filteredSkills, previewSkillId);
  const activeRowRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (open && shownSkill && document.activeElement === searchInputRef.current) {
      activeRowRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [open, shownSkill]);

  const confirmSkill = (skill: AgentSkillCatalogEntry) => {
    const title = t(`agent.skills.${skill.id}`, { defaultValue: skill.title });
    onSelect({ skillId: skill.id, title, version: skill.version });
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      {hideTrigger ? (
        anchorRef ? (
          <PopoverAnchor virtualRef={anchorRef} />
        ) : (
          <PopoverAnchor asChild>
            <span aria-hidden="true" className="pointer-events-none h-0 w-0 shrink-0" />
          </PopoverAnchor>
        )
      ) : (
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled}
            aria-label={t("chat.skills.title")}
            className="h-8 gap-1.5 rounded-lg px-2 text-xs text-muted-foreground"
          >
            <PuzzlePieceIcon className="h-3.5 w-3.5" />
            {t("chat.skills.title")}
            <CaretDownIcon className="h-3 w-3" />
          </Button>
        </PopoverTrigger>
      )}
      <PopoverContent
        side="top"
        align="start"
        collisionPadding={12}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          searchInputRef.current?.focus();
        }}
        onEscapeKeyDown={onEscape}
        onCloseAutoFocus={(event) => {
          if (hideTrigger) event.preventDefault();
        }}
        style={{ zIndex: 330 }}
        className="flex w-[min(94vw,700px)] max-h-[min(78dvh,var(--radix-popover-content-available-height,78dvh))] flex-col overflow-hidden p-0"
      >
        {loading ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("chat.skills.loading")}</p>
        ) : null}
        {!loading && skills.length === 0 ? (
          <p className="px-2.5 py-2 text-xs text-muted-foreground">{t("chat.skills.empty")}</p>
        ) : null}
        {!loading && skills.length > 0 ? (
          <div className="grid h-[min(78dvh,500px)] max-h-[min(78dvh,var(--radix-popover-content-available-height,78dvh))] grid-rows-[minmax(0,9rem)_minmax(0,1fr)] overflow-hidden md:grid-cols-[196px_minmax(0,1fr)] md:grid-rows-1">
            <div className="flex min-h-0 flex-col border-b border-border md:border-b-0 md:border-r">
              <div className="border-b border-border/70 p-2">
                <div className="flex items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1">
                  <MagnifyingGlassIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    onKeyDown={(event) => {
                      if (isComposingKey(event.nativeEvent)) {
                        event.stopPropagation();
                        return;
                      }
                      if (filteredSkills.length === 0) return;
                      const currentIdx = Math.max(
                        0,
                        filteredSkills.findIndex((item) => item.id === shownSkill?.id),
                      );
                      if (event.key === "ArrowDown") {
                        event.preventDefault();
                        const next = filteredSkills[(currentIdx + 1) % filteredSkills.length];
                        if (next) setPreviewSkillId(next.id);
                      } else if (event.key === "ArrowUp") {
                        event.preventDefault();
                        const prev =
                          filteredSkills[
                            (currentIdx + filteredSkills.length - 1) % filteredSkills.length
                          ];
                        if (prev) setPreviewSkillId(prev.id);
                      } else if (event.key === "Enter" && shownSkill) {
                        event.preventDefault();
                        confirmSkill(shownSkill);
                      }
                    }}
                    placeholder={t("shortcutsMenus.searchSkills")}
                    aria-label={t("shortcutsMenus.searchSkills")}
                    className="min-w-0 flex-1 bg-transparent text-xs text-foreground outline-hidden placeholder:text-muted-foreground"
                  />
                </div>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
                {filteredSkills.length === 0 ? (
                  <p className="px-3 py-4 text-xs text-muted-foreground">
                    {t("shortcutsMenus.noMatchingSkills")}
                  </p>
                ) : (
                  filteredSkills.map((skill, index) => {
                    const firstInGroup =
                      index === 0 || isPoster(skill) !== isPoster(filteredSkills[index - 1]!);
                    const title = t(`agent.skills.${skill.id}`, { defaultValue: skill.title });
                    const tone = skillPickerRowTone(skill.id, shownSkill?.id, committedSkillId);
                    const committed = tone === "selected" || tone === "selected-preview";
                    return (
                      <Fragment key={skill.id}>
                        {firstInGroup && !search.trim() && filteredSkills.some(isPoster) && (
                          <p
                            className={cn(
                              "px-2 py-2 text-[11px] font-medium text-muted-foreground",
                              index > 0 && "mt-1 border-t border-border pt-3",
                            )}
                          >
                            {t(isPoster(skill) ? "chat.skills.posters" : "chat.skills.moreSkills")}
                          </p>
                        )}
                        <button
                          type="button"
                          title={title}
                          ref={shownSkill?.id === skill.id ? activeRowRef : undefined}
                          onClick={() => setPreviewSkillId(previewSkill(previewSkillId, skill.id))}
                          onFocus={() => setPreviewSkillId(previewSkill(previewSkillId, skill.id))}
                          aria-pressed={committed}
                          className={cn(
                            "flex w-full items-center gap-1 rounded-lg px-2 py-2.5 text-left text-xs transition-colors",
                            SKILL_ROW_CLASS[tone],
                          )}
                        >
                          <span className="min-w-0 flex-1 break-words">{title}</span>
                          {committed ? (
                            <CheckIcon
                              className="h-3.5 w-3.5 shrink-0 text-primary"
                              weight="bold"
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                      </Fragment>
                    );
                  })
                )}
              </div>
            </div>
            {shownSkill ? (
              <SkillPreview
                key={shownSkill.id}
                skill={shownSkill}
                onClose={() => setOpen(false)}
                onSelect={(skill) => {
                  onSelect(skill);
                  setOpen(false);
                }}
                t={t}
              />
            ) : (
              <div className="flex items-center justify-center p-4 text-xs text-muted-foreground">
                {t("shortcutsMenus.noMatchingSkills")}
              </div>
            )}
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function SkillPreview({
  skill,
  onClose,
  onSelect,
  t,
}: {
  skill: AgentSkillCatalogEntry;
  onClose: () => void;
  onSelect: (skill: ComposerSkillAttrs) => void;
  t: ReturnType<typeof useTranslation<"canvas">>["t"];
}) {
  const title = t(`agent.skills.${skill.id}`, { defaultValue: skill.title });
  const style = homeSkills.find((item) => item.route === `/${skill.id}`);
  const requiresPhoto = skill.inputs.some((role) => role.kind === "image" && role.min > 0);
  const description = t(`agent.skills.${skill.id}Description`, {
    defaultValue: style?.copy.en[1] ?? skill.description,
  });

  return (
    <div className="flex min-h-0 flex-col">
      <div
        data-skill-picker-preview
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain p-3"
      >
        <div className="shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-semibold text-foreground">{title}</h3>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7"
              aria-label={t("common:actions.close")}
              onClick={onClose}
            >
              <XIcon className="size-4" />
            </Button>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{description}</p>
          {skill.category === "style" && !isPoster(skill) && (
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground/80">
              {t(requiresPhoto ? "chat.skills.requiredPhoto" : "chat.skills.optionalReference")}
            </p>
          )}
        </div>
        {style ? (
          <div className="grid min-h-40 flex-1 grid-cols-2 gap-3">
            <SkillPreviewImage src={style.beforeSrc} label={t("chat.skills.originalLabel")} />
            <SkillPreviewImage src={style.afterSrc} label={t("chat.skills.resultLabel")} />
          </div>
        ) : (
          <SkillExamples skill={skill} />
        )}
      </div>
      <div data-skill-picker-confirm className="shrink-0 border-t border-border bg-popover p-3">
        <Button
          type="button"
          size="sm"
          className="w-full"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onSelect({ skillId: skill.id, title, version: skill.version })}
        >
          {t("chat.skills.addToPrompt")} <ArrowElbowDownLeftIcon aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

function SkillExamples({ skill }: { skill: AgentSkillCatalogEntry }) {
  const { t, i18n } = useTranslation("canvas");
  const language = normalizeLanguage(i18n.resolvedLanguage ?? i18n.language);
  const [selected, setSelected] = useState<string>();
  const [failed, setFailed] = useState<string[]>([]);
  const samples = skillPreviewMedia(skill).filter((sample) => !failed.includes(sample.src));
  const active = samples.find((sample) => sample.src === selected) ?? samples[0];
  const outputSampleCount = samples.filter((sample) => sample.kind === "output").length;
  const count = outputSampleCount || skill.slots.reduce((sum, slot) => sum + slot.count, 0);
  const markFailed = (src: string) =>
    setFailed((prev) => (prev.includes(src) ? prev : [...prev, src]));
  if (!active) {
    return (
      <div className="rounded-lg bg-muted/60 p-3 text-xs">
        <p className="font-medium">{t("chat.skills.deliverables")}</p>
        {skill.slots.map((slot) => (
          <p key={slot.key} className="mt-2 text-muted-foreground">
            {slot.name[language]} × {slot.count}
          </p>
        ))}
      </div>
    );
  }
  return (
    <div className="flex min-h-52 flex-1 flex-col gap-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium">
          {active.kind === "output"
            ? t("chat.skills.outputs", { count })
            : t(active.kind === "input" ? "chat.skills.originalLabel" : "chat.skills.previewLabel")}
        </span>
        <span className="truncate text-muted-foreground" aria-live="polite">
          {active.alt[language]}
        </span>
      </div>
      <div className="relative min-h-28 flex-1 overflow-hidden rounded-lg bg-muted/60">
        <CdnImage
          key={active.src}
          src={active.src}
          alt={active.alt[language]}
          className="absolute inset-0 size-full object-contain"
          onError={() => markFailed(active.src)}
        />
      </div>
      {samples.length > 1 && (
        <div className="flex shrink-0 gap-1.5 overflow-x-auto py-0.5">
          {samples.map((sample) => (
            <button
              key={sample.src}
              type="button"
              aria-label={sample.alt[language]}
              aria-pressed={active.src === sample.src}
              onClick={() => setSelected(sample.src)}
              className="h-14 min-w-12 flex-1 overflow-hidden rounded-md border-2 border-transparent p-0.5 opacity-75 hover:opacity-100 focus-visible:outline-offset-[-2px] aria-pressed:border-primary aria-pressed:opacity-100"
            >
              <CdnImage
                src={sample.src}
                alt=""
                className="size-full rounded-sm bg-muted/60 object-contain"
                onError={() => markFailed(sample.src)}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function SkillPreviewImage({ src, label }: { src: string; label: string }) {
  return (
    <figure className="flex min-h-0 min-w-0 flex-col gap-1.5">
      <div className="relative min-h-0 flex-1">
        <CdnImage
          src={src}
          alt=""
          className="absolute inset-0 m-auto max-h-full max-w-full rounded-lg object-contain"
        />
      </div>
      <figcaption className="text-xs text-muted-foreground">{label}</figcaption>
    </figure>
  );
}
