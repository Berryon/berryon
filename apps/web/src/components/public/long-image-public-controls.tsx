import {
  type KlingLongImageLength,
  type KlingLongImageRole,
  type KlingLongImageSkill,
  klingLongImageReferenceIssue,
  klingWebpageRoles,
} from "@repo/shared";
import { MarketingSelect } from "@/components/ui/marketing-select";
import { uploadMarketingToolImage } from "@/lib/marketing-tool-client";
import type { modelGeneratorCopy } from "../../../marketing/components/marketing/marketing-model-generator-copy";
import type { MarketingLocale } from "../../../marketing/lib/i18n";

export type PublicLongImageReference = {
  file: File;
  id: string;
  name: string;
  previewUrl: string;
};

type ReferenceMessages = {
  readFailed: string;
  refDimensions: string;
  refRatio: string;
  refSize: string;
  refType: string;
};

type Copy = (typeof modelGeneratorCopy)[MarketingLocale]["longImage"];

export function LongImagePublicControls({
  copy,
  disabled,
  length,
  locale,
  maxReferences,
  onAddFiles,
  onLength,
  onRemove,
  onRole,
  onSkill,
  referenceError,
  references,
  role,
  skill,
}: {
  copy: Copy;
  disabled: boolean;
  length: KlingLongImageLength;
  locale: MarketingLocale;
  maxReferences: number;
  onAddFiles: (files: FileList | null) => void;
  onLength: (length: KlingLongImageLength) => void;
  onRemove: (id: string) => void;
  onRole: (role: KlingLongImageRole) => void;
  onSkill: (skill: KlingLongImageSkill) => void;
  referenceError: string | null;
  references: readonly PublicLongImageReference[];
  role: KlingLongImageRole;
  skill: KlingLongImageSkill;
}) {
  const inputId = `long-image-references-${locale}`;
  return (
    <div className="mt-5 grid gap-3">
      <label className="grid min-w-0 gap-1.5 text-sm" htmlFor={`${inputId}-mode`}>
        <span className="text-muted-foreground text-xs">{copy.mode}</span>
        <MarketingSelect
          disabled={disabled}
          id={`${inputId}-mode`}
          onValueChange={(value) => onSkill(value === "webpage" ? "webpage" : "ecommerce")}
          options={[
            { label: copy.ecommerce, value: "ecommerce" },
            { label: copy.webpage, value: "webpage" },
          ]}
          value={skill}
        />
      </label>
      {skill === "ecommerce" ? (
        <label className="grid min-w-0 gap-1.5 text-sm" htmlFor={`${inputId}-length`}>
          <span className="text-muted-foreground text-xs">{copy.length}</span>
          <MarketingSelect
            disabled={disabled}
            id={`${inputId}-length`}
            onValueChange={(value) => onLength(readLength(value))}
            options={[
              { label: copy.short, value: "short" },
              { label: copy.medium, value: "medium" },
              { label: copy.long, value: "long" },
            ]}
            value={length}
          />
        </label>
      ) : null}
      <div className="grid gap-1.5">
        <span className="text-muted-foreground text-xs">{copy.references}</span>
        <p className="text-muted-foreground text-xs leading-5">
          {skill === "ecommerce" ? copy.ecommerceHint : copy.webpageHint}
        </p>
        <label
          className="inline-flex h-11 w-fit cursor-pointer items-center rounded-xl border border-border px-4 text-sm"
          htmlFor={inputId}
        >
          {copy.add}
          <input
            accept="image/jpeg,image/png"
            className="sr-only"
            disabled={disabled || references.length >= maxReferences}
            id={inputId}
            multiple
            onChange={(event) => {
              onAddFiles(event.currentTarget.files);
              event.currentTarget.value = "";
            }}
            type="file"
          />
        </label>
        {references.length > 0 ? (
          <ul className="grid gap-2">
            {references.map((reference, index) => (
              <li className="flex items-center gap-3" key={reference.id}>
                <img // cdn-image-ok: previewUrl is a local blob URL from the selected file.
                  alt=""
                  className="h-14 w-14 rounded-lg object-cover"
                  height={56}
                  src={reference.previewUrl}
                  width={56}
                />
                <span className="min-w-0 flex-1 truncate text-sm">
                  {referenceLabel(copy, skill, role, index, references.length)} {reference.name}
                </span>
                <button
                  className="text-sm underline underline-offset-4"
                  disabled={disabled}
                  onClick={() => onRemove(reference.id)}
                  type="button"
                >
                  {copy.remove}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {skill === "webpage" && references.length === 1 ? (
          <label className="grid min-w-0 gap-1.5 text-sm" htmlFor={`${inputId}-role`}>
            <span className="text-muted-foreground text-xs">{copy.role}</span>
            <MarketingSelect
              disabled={disabled}
              id={`${inputId}-role`}
              onValueChange={(value) => onRole(value === "subject" ? "subject" : "style")}
              options={[
                { label: copy.style, value: "style" },
                { label: copy.subject, value: "subject" },
              ]}
              value={role}
            />
          </label>
        ) : null}
        {referenceError ? <p className="text-destructive text-xs">{referenceError}</p> : null}
        <p className="text-muted-foreground text-xs leading-5">{copy.wait}</p>
      </div>
    </div>
  );
}

export function trimLongImageReferences(
  references: readonly PublicLongImageReference[],
  skill: KlingLongImageSkill,
): PublicLongImageReference[] {
  const max = skill === "ecommerce" ? 3 : 2;
  for (const removed of references.slice(max)) URL.revokeObjectURL(removed.previewUrl);
  return references.slice(0, max).map((reference) => reference);
}

export function removeLongImageReference(
  references: readonly PublicLongImageReference[],
  id: string,
): PublicLongImageReference[] {
  const removed = references.find((reference) => reference.id === id);
  if (removed) URL.revokeObjectURL(removed.previewUrl);
  return references.filter((reference) => reference.id !== id);
}

export async function appendLongImageReferences(input: {
  files: FileList | null;
  messages: ReferenceMessages;
  references: readonly PublicLongImageReference[];
  skill: KlingLongImageSkill;
}) {
  if (!input.files?.length) return { error: null, references: input.references };
  const max = input.skill === "ecommerce" ? 3 : 2;
  const next = [...input.references];
  let error: string | null = null;
  for (const file of input.files) {
    if (next.length >= max) break;
    try {
      const size = await readLocalImageSize(file);
      const issue = klingLongImageReferenceIssue({
        fileSize: file.size,
        height: size.height,
        mimeType: file.type || undefined,
        width: size.width,
      });
      if (issue) {
        error = longImageReferenceMessage(input.messages, issue.code);
        break;
      }
      next.push({
        file,
        id: crypto.randomUUID(),
        name: file.name,
        previewUrl: URL.createObjectURL(file),
      });
      error = null;
    } catch {
      error = input.messages.readFailed;
      break;
    }
  }
  return { error, references: next };
}

export async function uploadLongImageRequest(input: {
  length: KlingLongImageLength;
  references: readonly PublicLongImageReference[];
  role: KlingLongImageRole;
  skill: KlingLongImageSkill;
}) {
  const referenceImageUrls: string[] = [];
  for (const reference of input.references) {
    referenceImageUrls.push(await uploadMarketingToolImage(reference.file));
  }
  const webpageRoles =
    input.skill === "webpage"
      ? klingWebpageRoles(referenceImageUrls.length, input.role)
      : undefined;
  return {
    longImage: {
      skill: input.skill,
      ...(input.skill === "ecommerce" ? { length: input.length } : {}),
      ...(webpageRoles ? { webpageRoles } : {}),
    },
    referenceImageUrls: referenceImageUrls.length > 0 ? referenceImageUrls : undefined,
  };
}

function longImageReferenceMessage(messages: ReferenceMessages, code: string) {
  if (code === "KLING_LONG_IMAGE_REF_TYPE") return messages.refType;
  if (code === "KLING_LONG_IMAGE_REF_SIZE") return messages.refSize;
  if (code === "KLING_LONG_IMAGE_REF_DIMENSIONS") return messages.refDimensions;
  if (code === "KLING_LONG_IMAGE_REF_RATIO") return messages.refRatio;
  return messages.readFailed;
}

function readLocalImageSize(file: File) {
  return new Promise<{ height: number; width: number }>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image(); // cdn-image-ok: src is a local blob URL from File.
    img.onload = () => {
      const size = { height: img.naturalHeight, width: img.naturalWidth };
      URL.revokeObjectURL(url);
      resolve(size);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("read"));
    };
    img.src = url;
  });
}

function readLength(value: string): KlingLongImageLength {
  if (value === "short" || value === "long") return value;
  return "medium";
}

function referenceLabel(
  copy: Copy,
  skill: KlingLongImageSkill,
  role: KlingLongImageRole,
  index: number,
  count: number,
) {
  if (skill === "ecommerce") return `${index + 1}.`;
  if (count === 1) return role === "subject" ? copy.subject : copy.style;
  return index === 0 ? copy.style : copy.subject;
}
