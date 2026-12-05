import type { NodeFlowPromptPart } from "@repo/shared";
import {
  filterMentionSubjects,
  type MentionSubject,
  type MentionSubjectPart,
  mentionSubjectParts,
} from "@/lib/mention-subject";
import type { NodeFlowReference } from "@/lib/node-flow-references";
import { assetFolderPath, buildAssetFolderTree } from "../../lib/asset-folder-tree";

export type NodeFlowAssetMention = Extract<NodeFlowPromptPart, { type: "asset" }>;
export type NodeFlowMentionSelection = NodeFlowReference | NodeFlowAssetMention;

export interface MentionFolder {
  id: string | null;
  name: string;
  parentId?: string | null;
}

export function mentionUnfiledLabel(
  folders: readonly MentionFolder[],
  label: string,
  collisionLabel: string,
): string {
  const normalized = label.trim().toLowerCase();
  const collision = folders.some(
    (folder) => folder.id !== null && folder.name.trim().toLowerCase() === normalized,
  );
  return collision ? collisionLabel : label;
}

export function mentionAssetFolderPath(
  folderId: string | null,
  folders: readonly MentionFolder[],
  unfiledLabel: string,
): string | undefined {
  if (folderId === null) return `/${unfiledLabel}`;
  const path = assetFolderPath(realMentionFolders(folders), folderId);
  return path.length ? `/${path.map((folder) => folder.name).join("/")}` : undefined;
}

/** Keep legacy null assets separately selectable beside real folders, including Others. */
export function mentionRootFolders(
  folders: readonly MentionFolder[],
  canBrowseFolders: boolean,
  unfiledLabel: string,
): MentionFolder[] {
  const roots = mentionChildFolders(folders, undefined);
  if (!canBrowseFolders) return roots;
  return [...roots, { id: null, name: unfiledLabel }];
}

function realMentionFolders(folders: readonly MentionFolder[]) {
  return folders.filter((folder): folder is MentionFolder & { id: string } => folder.id !== null);
}

/** Use the normalized tree so orphaned/cyclic records remain navigable without loops. */
export function mentionChildFolders(
  folders: readonly MentionFolder[],
  parentId: string | null | undefined,
): MentionFolder[] {
  if (parentId === null) return [];
  const roots = buildAssetFolderTree(realMentionFolders(folders));
  if (parentId === undefined) return roots.map((branch) => branch.folder);
  const pending = [...roots];
  while (pending.length) {
    const branch = pending.pop();
    if (!branch) continue;
    if (branch.folder.id === parentId) return branch.children.map((child) => child.folder);
    pending.push(...branch.children);
  }
  return [];
}

export function mentionParentFolder(
  folders: readonly MentionFolder[],
  folderId: string | null,
): MentionFolder | null {
  if (folderId === null) return null;
  return assetFolderPath(realMentionFolders(folders), folderId).at(-2) ?? null;
}

export interface MentionAssetRecord {
  id: string;
  type: string;
  title: string;
  folderId: string | null;
  r2Url: string | null;
  thumbnailR2Url: string | null;
  width: number | null;
  height: number | null;
}

export interface MentionAsset {
  part: NodeFlowAssetMention;
  folderId: string | null;
}

export type MentionRow =
  | { kind: "linked"; reference: NodeFlowReference }
  | { kind: "folder" | "back"; folder: MentionFolder }
  | { kind: "asset"; asset: MentionAsset; path?: string }
  | { kind: "subject"; subject: MentionSubject; parts: MentionSubjectPart[] }
  | { kind: "more"; section: "linked" | "library"; count: number };

export function filterMentionReferences(references: readonly NodeFlowReference[], query: string) {
  const normalized = query.trim().toLocaleLowerCase();
  return references.filter(
    (reference) =>
      reference.type === "image" &&
      reference.media &&
      (!normalized ||
        reference.title.toLocaleLowerCase().includes(normalized) ||
        `${reference.number}` === normalized.replace(/^#/, "")),
  );
}

/**
 * Subject rows for the @ picker (matrix AS11).
 *
 * Subjects without an image reference cannot contribute anything to the prompt, so they are
 * skipped. Filtering/highlighting order follows the frozen subject helpers; the input is untouched.
 */
export function mentionSubjectRows(
  subjects: readonly MentionSubject[],
  query: string,
): MentionRow[] {
  return filterMentionSubjects(subjects, query).flatMap((subject) => {
    const parts = mentionSubjectParts(subject);
    return parts.length > 0 ? [{ kind: "subject" as const, subject, parts }] : [];
  });
}

export function mentionAssetFromRecord(asset: MentionAssetRecord): MentionAsset | null {
  if (asset.type !== "image" || !asset.r2Url || asset.title.length > 255) return null;
  return {
    folderId: asset.folderId,
    part: {
      type: "asset",
      assetId: asset.id,
      title: asset.title,
      media: {
        url: asset.r2Url,
        ...(asset.width && asset.width > 0 ? { width: asset.width } : {}),
        ...(asset.height && asset.height > 0 ? { height: asset.height } : {}),
      },
      ...(asset.thumbnailR2Url ? { previewUrl: asset.thumbnailR2Url } : {}),
    },
  };
}

/** Preserve the single response's order and exclude unusable or repeated resources. */
export function mentionAssetsFromRecords(records: readonly MentionAssetRecord[]) {
  const seen = new Set<string>();
  return records.flatMap((record) => {
    if (seen.has(record.id)) return [];
    seen.add(record.id);
    const asset = mentionAssetFromRecord(record);
    return asset ? [asset] : [];
  });
}

/** Source Sv uses three initial rows independently in each root section. */
export function collapseMentionRows(
  rows: MentionRow[],
  section: "linked" | "library",
  expanded: boolean,
): MentionRow[] {
  if (expanded || rows.length <= 3) return rows;
  return [...rows.slice(0, 3), { kind: "more", section, count: rows.length - 3 }];
}
