import { CheckIcon, CopyIcon, TextAlignLeftIcon } from "@phosphor-icons/react";
import type { SharedFlowNode } from "@repo/shared";
import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { CdnImage } from "@/components/common/cdn-image";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

export function hasSharedDetails(node: SharedFlowNode) {
  return Boolean(node.prompt || node.negativePrompt || node.references.length || node.text);
}

function CopyableText({ label, text }: { label: string; text: string }) {
  const { t } = useTranslation("nodeFlow");
  const [copied, setCopied] = useState(false);
  return (
    <section className="space-y-2">
      <header className="flex h-7 items-center justify-between">
        <h3 className="text-muted-foreground text-xs">{label}</h3>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 rounded-lg [&_svg]:size-4"
          aria-label={`${t(copied ? "sharing.copied" : "p1.format.copy")} · ${label}`}
          onClick={() => {
            void navigator.clipboard.writeText(text).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
          onBlur={() => setCopied(false)}
        >
          {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
        </Button>
      </header>
      <p className="select-text whitespace-pre-wrap break-words text-sm leading-6">{text}</p>
    </section>
  );
}

export function SharedFlowDetails({
  node,
  title,
  mediaUrl,
  open,
  onOpenChange,
}: {
  node: SharedFlowNode;
  title: string;
  mediaUrl: (media: string) => string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation("nodeFlow");
  const phone = open && window.matchMedia("(max-width: 640px)").matches;
  const references = [
    ...new Map(node.references.map((item) => [item.media ?? item.title, item])).values(),
  ];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={phone ? "bottom" : "right"}
        aria-describedby={undefined}
        style={{ zIndex: 600 }}
        overlayClassName="bg-transparent backdrop-blur-none dark:bg-transparent"
        className={cn(
          "flex flex-col gap-5 overflow-y-auto overscroll-contain border border-border p-5 text-foreground",
          phone
            ? "max-h-[70dvh] rounded-t-2xl"
            : "top-20 right-3 bottom-auto h-auto max-h-[calc(100dvh-92px)] w-[min(360px,calc(100vw-24px))] rounded-2xl",
        )}
      >
        <SheetTitle className="truncate pr-8 font-medium text-sm">{title}</SheetTitle>
        {node.text && <CopyableText label={t("p1.textContent")} text={node.text} />}
        {node.prompt && <CopyableText label={t("sharing.prompt")} text={node.prompt} />}
        {node.negativePrompt && (
          <CopyableText label={t("sharing.negative")} text={node.negativePrompt} />
        )}
        {references.length > 0 && (
          <ul className="grid grid-cols-3 gap-2">
            {references.map(({ media, title: name }) => (
              <li key={media ?? name} className="min-w-0 space-y-1">
                <span className="block aspect-square overflow-hidden rounded-lg bg-muted">
                  {media && (
                    <CdnImage
                      className="h-full w-full object-cover"
                      src={mediaUrl(media)}
                      alt={name}
                      loading="lazy"
                    />
                  )}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">{name}</span>
              </li>
            ))}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function SharedPromptButton({
  node,
  title,
  mediaUrl,
  className,
  ...button
}: Pick<ComponentProps<typeof SharedFlowDetails>, "node" | "title" | "mediaUrl"> &
  Pick<ComponentProps<typeof Button>, "className" | "style" | "tabIndex">) {
  const { t } = useTranslation("nodeFlow");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={className}
        onClick={() => setOpen(true)}
        {...button}
      >
        <TextAlignLeftIcon aria-hidden />
        {t("sharing.prompt")}
      </Button>
      <SharedFlowDetails
        node={node}
        title={title}
        mediaUrl={mediaUrl}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
