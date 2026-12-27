import { ArrowSquareOutIcon, CheckIcon, MagnifyingGlassPlusIcon } from "@phosphor-icons/react";
import {
  type ActionStatus,
  type AgentInspirationIntent,
  agentWebSearchSourceSchema,
  type InspirationCard,
  inspirationCardSchema,
} from "@repo/shared";
import { createContext, useContext, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Dialog, DialogClose, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { inspirationPreview } from "@/lib/agent/inspiration-previews";
import { cn } from "@/lib/utils";
import { inspirationDrafts } from "@/locales/inspiration-drafts";

type Search = NonNullable<ActionStatus["webSearch"]>;
const roles = ["light", "composition", "palette", "material"] as const;
type Role = (typeof roles)[number];
type Selection = Record<string, Role>;
export type AppendInspiration = (text: string, intent: AgentInspirationIntent) => boolean;
export const InspirationComposer = createContext<AppendInspiration | null>(null);

function ReferenceTile({
  card,
  source,
  selected,
  toggle,
  similar,
}: {
  card: InspirationCard;
  source: Search["sources"][number];
  selected: boolean;
  toggle: () => void;
  similar?: () => void;
}) {
  const { t } = useTranslation("canvas");
  const [failed, setFailed] = useState(false);
  const url = !failed && inspirationPreview(card.id);
  const label = card.notes.label;
  const link = (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground hover:underline"
    >
      <span className="truncate">{new URL(source.url).hostname.replace(/^www\./, "")}</span>
      <ArrowSquareOutIcon className="size-3 shrink-0" />
    </a>
  );
  return (
    <div className="min-w-0 space-y-1">
      <div
        className={cn(
          "relative overflow-hidden rounded-xl bg-muted",
          selected ? "ring-2 ring-primary" : "ring-1 ring-border",
        )}
      >
        <button
          type="button"
          className="relative flex w-full flex-col cursor-pointer overflow-hidden rounded-xl focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          aria-label={label}
          aria-pressed={selected}
          onClick={toggle}
        >
          <span className="relative grid w-full aspect-[1.45] place-items-center bg-black/30">
            {url ? (
              <CdnImage
                src={url}
                referrerPolicy="no-referrer"
                alt=""
                className="absolute inset-0 h-full w-full object-contain"
                onError={() => setFailed(true)}
              />
            ) : (
              <span className="text-xs text-muted-foreground">{t("inspiration.expired")}</span>
            )}
          </span>
          <span
            className={cn(
              "absolute top-2 right-2 grid size-5 place-items-center rounded-full border",
              selected
                ? "border-primary bg-primary text-primary-foreground"
                : "border-white/90 bg-black/30",
            )}
          >
            {selected && <CheckIcon weight="bold" className="size-3.5" />}
          </span>
          <span className="flex w-full items-center gap-1 px-2 py-1.5 text-left text-xs text-foreground">
            <span className="font-mono text-[10px] opacity-75">{card.sourceIndex + 1}</span>
            <span className="truncate">{label}</span>
          </span>
        </button>
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              className="absolute top-1.5 left-1.5 grid size-7 place-items-center rounded-lg bg-black/50 text-white hover:bg-black/75"
              aria-label={t("inspiration.preview", { label })}
            >
              <MagnifyingGlassPlusIcon className="size-4" />
            </button>
          </DialogTrigger>
          <DialogContent
            className="max-h-[90dvh] w-[94%] gap-3 overflow-auto p-4"
            srTitle={label}
            srDescription={t("inspiration.rights")}
            closeLabel={t("imagePreview.close")}
          >
            <strong className="pr-9 text-sm">{label}</strong>
            {url ? (
              <CdnImage
                src={url}
                referrerPolicy="no-referrer"
                alt={label}
                className="max-h-[44dvh] w-full rounded-lg bg-muted object-contain"
                onError={() => setFailed(true)}
              />
            ) : (
              <p>{t("inspiration.expired")}</p>
            )}
            {link}
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-xs">
              {roles.map((role) => (
                <div className="contents" key={role}>
                  <dt className="text-muted-foreground">{t(`inspiration.${role}`)}</dt>
                  <dd>{card.notes[role]}</dd>
                </div>
              ))}
            </dl>
            <p className="text-xs text-muted-foreground">{t("inspiration.rights")}</p>
            <div className="flex gap-2 text-sm">
              {similar && (
                <DialogClose asChild>
                  <button type="button" onClick={similar} className="flex-1 rounded-lg border p-2">
                    {t("inspiration.similar")}
                  </button>
                </DialogClose>
              )}
              <DialogClose asChild>
                <button
                  type="button"
                  onClick={toggle}
                  className="flex-1 rounded-lg bg-primary p-2 text-primary-foreground"
                >
                  {t(selected ? "inspiration.remove" : "inspiration.select")}
                </button>
              </DialogClose>
            </div>
          </DialogContent>
        </Dialog>
      </div>
      {link}
    </div>
  );
}
export function AgentInspiration({ search }: { search: Search }) {
  const { t } = useTranslation("canvas");
  const append = useContext(InspirationComposer);
  const [selection, setSelection] = useState<Selection>({});
  const [notice, setNotice] = useState("");
  const cards =
    search.cards?.filter(
      (card) =>
        inspirationCardSchema.safeParse(card).success &&
        agentWebSearchSourceSchema.safeParse(search.sources[card.sourceIndex]).success,
    ) ?? [];
  if (!cards.length) return null;
  const traits = cards.flatMap(({ notes }) => Object.values(notes)).join(" ");
  const locale = search.referenceLocale ?? search.cardLanguage;
  const draft =
    locale && Object.hasOwn(inspirationDrafts, locale)
      ? inspirationDrafts[locale as keyof typeof inspirationDrafts]
      : inspirationDrafts[
          /\p{Script=Han}/u.test(traits) &&
          !/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(traits)
            ? "zh"
            : "en"
        ];
  const selected = cards.filter((card) => selection[card.id]);
  const brief = selected
    .map(({ id, sourceIndex, notes }) => {
      const role = selection[id];
      return `${draft.item(sourceIndex + 1)} · ${draft.roles[role]}「${notes[role]}」`;
    })
    .join(" · ");
  function apply(text: string, intent: AgentInspirationIntent) {
    setNotice(append?.(text, intent) ? "inspiration.added" : "inspiration.busy");
  }
  function choose(id: string, role?: Role) {
    setNotice("");
    setSelection((prev) => {
      const copy = { ...prev };
      if (role) copy[id] = role;
      else delete copy[id];
      return copy;
    });
  }
  return (
    <section
      data-inspiration=""
      className="w-full min-w-0 space-y-3 py-1"
      aria-label={t("inspiration.title")}
    >
      <div className="flex items-center justify-between gap-1">
        <strong className="text-sm">{t("inspiration.title")}</strong>
        <span className="text-xs text-muted-foreground">
          {t("inspiration.count", { count: selected.length })}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-x-2.5 gap-y-3 px-0.5">
        {cards.map((card) => (
          <ReferenceTile
            key={card.id}
            card={card}
            source={search.sources[card.sourceIndex]}
            selected={!!selection[card.id]}
            toggle={() =>
              choose(card.id, selection[card.id] ? undefined : roles[card.sourceIndex % 4])
            }
            similar={
              append
                ? () =>
                    apply(
                      draft.similar(
                        card.sourceIndex + 1,
                        [
                          card.notes.label,
                          card.notes.light,
                          card.notes.composition,
                          card.notes.palette,
                          card.notes.material,
                        ].join(" · "),
                      ),
                      { kind: "similar", cardId: card.id },
                    )
                : undefined
            }
          />
        ))}
      </div>
      {selected.map(({ id, sourceIndex, notes }) => (
        <fieldset key={id} aria-label={notes.label} className="flex items-center gap-1 text-[11px]">
          <span className="w-8 shrink-0">{t("inspiration.item", { number: sourceIndex + 1 })}</span>
          {roles.map((role) => (
            <button
              type="button"
              key={role}
              aria-pressed={selection[id] === role}
              onClick={() => choose(id, role)}
              className="flex-1 rounded-lg border border-transparent bg-muted py-1.5 text-muted-foreground hover:text-foreground aria-pressed:border-primary/40 aria-pressed:bg-primary/10 aria-pressed:text-primary"
            >
              {t(`inspiration.${role}`)}
            </button>
          ))}
        </fieldset>
      ))}
      {brief && <p className="text-xs leading-5">{brief}</p>}
      {brief && append && (
        <button
          className="w-full rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"
          type="button"
          onClick={() =>
            apply(draft.plan(brief), {
              kind: "plan",
              selections: selected.map(({ id }) => ({ cardId: id, role: selection[id] })),
            })
          }
        >
          {t("inspiration.apply")}
        </button>
      )}
      <p className="text-[11px] text-muted-foreground" role="status">
        {t(notice || "inspiration.hint")}
      </p>
    </section>
  );
}
