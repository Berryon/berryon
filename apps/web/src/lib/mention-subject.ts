/**
 * Mapping layer for @-referencing saved subjects (matrix AS11).
 *
 * A subject stores ordered media refs that can be images or videos; chat/prompt mentions can only
 * attach image asset parts, so this module converts a subject into the ordered image parts the
 * mention picker inserts, filtering/capping them, and filters subjects for the picker search.
 */
export interface MentionSubjectRef {
  mediaId: string;
  url: string;
  mediaType: "image" | "video";
  width?: number;
  height?: number;
}

export interface MentionSubject {
  id: string;
  name: string;
  description: string;
  refs: MentionSubjectRef[];
}

export interface MentionSubjectPart {
  assetId: string;
  title: string;
  media: { url: string; width?: number; height?: number };
  previewUrl?: string;
}

/** Frozen cap matching `MAX_SUBJECT_REFS`: one subject can never expand into more parts. */
export const MENTION_SUBJECT_MAX_PARTS = 12;

/**
 * Owner-scoped cache key for the @ mention subject query. Subjects are personal data, so the
 * owner id must be part of the key to avoid showing a previous account's subjects after an
 * in-app session switch.
 */
export function mentionSubjectsQueryKey(ownerId: string | null) {
  return ["subjects", "mention", ownerId] as const;
}

/**
 * Converts a subject into ordered image mention parts.
 *
 * Only image refs are used (videos cannot be attached as asset prompt parts), duplicates by
 * `mediaId` keep their first occurrence, and the result stops at `MENTION_SUBJECT_MAX_PARTS`.
 */
export function mentionSubjectParts(subject: MentionSubject): MentionSubjectPart[] {
  if (!subject || !Array.isArray(subject.refs)) return [];
  const parts: MentionSubjectPart[] = [];
  const seen = new Set<string>();
  for (const ref of subject.refs) {
    if (parts.length >= MENTION_SUBJECT_MAX_PARTS) break;
    if (ref?.mediaType !== "image") continue;
    if (!ref.mediaId || !ref.url || seen.has(ref.mediaId)) continue;
    seen.add(ref.mediaId);
    parts.push({
      assetId: ref.mediaId,
      title: subject.name,
      media: {
        url: ref.url,
        ...(ref.width !== undefined ? { width: ref.width } : {}),
        ...(ref.height !== undefined ? { height: ref.height } : {}),
      },
      previewUrl: ref.url,
    });
  }
  return parts;
}

/** Case-insensitive name/description filter. An empty query keeps every subject in order. */
export function filterMentionSubjects(
  subjects: readonly MentionSubject[],
  query: string,
): MentionSubject[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return [...subjects];
  return subjects.filter((subject) => {
    if (!subject) return false;
    return `${subject.name} ${subject.description}`.toLowerCase().includes(needle);
  });
}

/** Frozen subject-name limit shared with the subject dialog input. */
export const MENTION_SUBJECT_CREATE_NAME_LIMIT = 80;

/** Prefills the subject create dialog from the current @ query (trimmed and capped). */
export function normalizeMentionSubjectCreateName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, MENTION_SUBJECT_CREATE_NAME_LIMIT);
}
