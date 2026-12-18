import {
  type AgentContextShape,
  type BrandKitContent,
  formatCostUsd,
  type GenerationTaskResult,
  type TaskChargeReceipt,
} from "@repo/shared";
import type { ProjectAgentMemoryContent } from "../../db/schema-project-agent-memories";
import { isSelfHostMode } from "../../lib/self-host-mode";
import type { ImageRevision } from "./image-revisions";
import { projectSavedImage } from "./question-canvas-context";

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

// Free-form copy, prompts and notes may themselves contain pasted media URLs.
export function fileText(value: unknown): string {
  return typeof value === "string"
    ? value.replace(/(?:(?:https?|s3|r2|file):\/\/|data:|\/\/)[^\s<>"']+/giu, "[resource]")
    : "";
}

// tldraw stores visible text in ProseMirror nodes. Ignore marks and their URL attributes.
function visibleText(value: unknown): string {
  const node = record(value);
  if (node.type === "text") return typeof node.text === "string" ? node.text : "";
  if (node.type === "hardBreak") return "\n";
  if (!Array.isArray(node.content)) return "";
  return node.content.map(visibleText).join(node.type === "doc" ? "\n" : "");
}

export function savedFileShapes(document: unknown): AgentContextShape[] {
  const store = record(record(record(document).document).store);
  return Object.entries(store)
    .flatMap(([id, raw]) => {
      const shape = record(raw);
      if (
        shape.typeName !== "shape" ||
        shape.id !== id ||
        !id.startsWith("shape:") ||
        typeof shape.type !== "string"
      )
        return [];
      const props = record(shape.props);
      const meta = record(shape.meta);
      const asset = record(record(store[String(props.assetId)]).props);
      const base =
        shape.type === "image"
          ? projectSavedImage(shape, id, store)
          : {
              id,
              type: shape.type,
              x: Number(shape.x) || 0,
              y: Number(shape.y) || 0,
              w: Number(props.w) || 0,
              h: Number(props.h) || 0,
            };
      return [
        {
          ...base,
          props: {
            ...("props" in base ? base.props : {}),
            title: props.title,
            content: props.content ?? props.text ?? visibleText(props.richText),
            artifactIntent: meta.artifactIntent ?? props.primaryArtifact,
            originalWidth: meta.originalWidth ?? asset.w,
            originalHeight: meta.originalHeight ?? asset.h,
            aspectRatio: meta.aspectRatio,
            prompt: meta.prompt,
          },
        },
      ];
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export type FileTask = {
  id: string;
  type: string;
  createdAt: Date;
  finishedAt: Date | null;
  status: string;
  errorCode: string | null;
  requestPayload: unknown;
  results: GenerationTaskResult[] | null;
  legacyResultCount: number;
  chargeReceipt: TaskChargeReceipt;
};

export function taskInputUrls(requestPayload: unknown) {
  const request = record(requestPayload);
  const payload = record(request.payload ?? request);
  return [
    payload.imageUrl,
    payload.imageData,
    payload.maskData,
    payload.image,
    payload.videoUrl,
    payload.referenceImage,
    payload.startImage,
    payload.endImage,
    ...(Array.isArray(payload.referenceImages) ? payload.referenceImages : []),
    ...(Array.isArray(payload.referenceAudios) ? payload.referenceAudios : []),
    ...(Array.isArray(payload.referenceVideos) ? payload.referenceVideos : []),
  ].filter((v): v is string => typeof v === "string");
}

export function taskSummary(
  row: Pick<FileTask, "id" | "createdAt" | "finishedAt" | "status" | "type">,
  operation: unknown,
) {
  return [
    row.id,
    `createdAt=${row.createdAt.toISOString()}`,
    ...(row.finishedAt ? [`finishedAt=${row.finishedAt.toISOString()}`] : []),
    row.status,
    fileText(operation).slice(0, 80) || (row.type === "image_generate" ? "generate" : row.type),
  ].join(" | ");
}

export function renderTask(task: FileTask, reference: (url: string) => string | undefined) {
  const request = record(task.requestPayload);
  const payload = record(request.payload ?? request);
  const artifact = record(record(request.metadata).agentArtifact);
  const ref = (url: unknown) =>
    typeof url === "string" ? fileText(reference(url)) || "unverified" : undefined;
  const urls = taskInputUrls(task.requestPayload);
  const receipt = task.chargeReceipt;
  const outputs = task.results?.length
    ? task.results.map(
        (r, i) =>
          `generation:${task.id}:${i + 1} ${r.mediaType}${r.width && r.height ? ` ${r.width}x${r.height}` : ""}`,
      )
    : Array.from({ length: task.legacyResultCount }, (_, i) => `generation:${task.id}:${i + 1}`);
  const summary = taskSummary(task, request.operation);
  const lines = [
    summary,
    `inputs: ${urls.map(ref).join(", ") || "none recorded"}`,
    `base: ${ref(artifact.editBaseUrl) ?? "none recorded"}`,
    `supporting: ${
      urls
        .filter((u) => u !== artifact.editBaseUrl)
        .map(ref)
        .join(", ") || "none recorded"
    }`,
    ...(Array.isArray(artifact.supersedesShapeIds) && artifact.supersedesShapeIds.length
      ? [`supersedes: ${artifact.supersedesShapeIds.map(fileText).join(", ")}`]
      : []),
    `outputs: ${outputs.join(", ") || "none recorded"}`,
    `error code: ${fileText(task.errorCode) || "none"}`,
    isSelfHostMode()
      ? "Provider billing is external. Do not infer charges or refunds from task status."
      : `charge receipt: ${receipt.chargedMicroUsd == null || receipt.reservedMicroUsd == null || receipt.refundedMicroUsd == null ? "unverified" : `reserved ${formatCostUsd(receipt.reservedMicroUsd)}, refunded ${formatCostUsd(receipt.refundedMicroUsd)}, charged ${formatCostUsd(receipt.chargedMicroUsd)}`}`,
    `intent: ${fileText(artifact.intent)}`,
    `prompt: ${fileText(payload.prompt)}`,
  ];
  return { summary, lines };
}

export function renderShape(
  shape: AgentContextShape,
  selected: boolean,
  revision?: ImageRevision,
  taskIntent?: string | null,
) {
  const p = shape.props ?? {};
  const lineage = revision
    ? [
        revision.alias,
        `family ${revision.family}`,
        revision.head ? "head" : "superseded",
        revision.sourceRound && `source R${revision.sourceRound}`,
      ]
        .filter(Boolean)
        .join(", ")
    : "no recorded revision";
  return [
    fileText(shape.id),
    (fileText(p.mediaType) || fileText(shape.type)).slice(0, 100),
    `${shape.w}x${shape.h}`,
    revision?.aspectRatio ?? fileText(p.aspectRatio).slice(0, 40),
    lineage,
    selected ? "selected" : "",
    fileText(p.artifactIntent ?? taskIntent).slice(0, 160),
  ]
    .filter(Boolean)
    .join(" | ")
    .replaceAll("\n", " ");
}

type FileBrand = Pick<BrandKitContent, "references" | "identity" | "constraints"> & {
  visualDirection: Pick<
    BrandKitContent["visualDirection"],
    "primaryColors" | "secondaryColors" | "neutralColors" | "typography" | "layoutSystem"
  >;
};
export function renderBrand(kit?: { name: string; content: FileBrand }) {
  if (!kit) return "No brand kit.";
  const { visualDirection: visual, references, constraints, identity } = kit.content;
  return [
    kit.name,
    identity.positioning,
    ...[...visual.primaryColors, ...visual.secondaryColors, ...(visual.neutralColors ?? [])].map(
      (c) => [c.name, c.hex, c.usage].filter(Boolean).join(" "),
    ),
    ...Object.entries(visual.typography).map(
      ([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : v}`,
    ),
    ...references.map(
      (r) =>
        `${r.type === "logo" ? "brand-logo:" : ""}${r.id} | ${r.type} | ${r.note ?? ""} | generation reference: ${r.useAsGenerationReference}`,
    ),
    `logo placement: ${visual.layoutSystem?.logoPlacement ?? ""}`,
    ...(constraints.mustUse ?? []).map((s) => `must use: ${s}`),
    ...constraints.avoid.map((s) => `avoid: ${s}`),
    ...(constraints.priorityRules ?? []),
  ]
    .map(fileText)
    .join("\n");
}

export function renderMemory(memory?: ProjectAgentMemoryContent) {
  if (!memory) return "No project memory.";
  return (["summary", "decisions", "constraints", "openLoops"] as const)
    .map((key) => {
      const value = memory[key];
      return `## ${key}\n${(Array.isArray(value) ? value : [value]).map(fileText).join("\n")}`;
    })
    .join("\n");
}
