import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { quietApi, unwrap } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import {
  filterMentionSubjects,
  type MentionSubject,
  type MentionSubjectRef,
  mentionSubjectsQueryKey,
} from "@/lib/mention-subject";

const MENTION_SUBJECT_STALE_TIME_MS = 30_000;

/**
 * Loads saved subjects for the @ mention picker and filters them locally (matrix AS11).
 *
 * The query only runs while the picker is open and reuses the cache for 30s, so reopening the
 * picker stays instant; subject library mutations are expected to invalidate `["subjects"]`.
 * Request failures never throw: they surface as `failed` so the picker can keep its other groups.
 */
export function useMentionSubjects(input: { open: boolean; query: string }): {
  subjects: MentionSubject[];
  loading: boolean;
  failed: boolean;
} {
  const { open, query } = input;
  const { data: session, isPending: sessionPending } = useSession();
  const ownerId = !sessionPending && session?.user.id ? session.user.id : null;
  const subjectsQuery = useQuery({
    queryKey: mentionSubjectsQueryKey(ownerId),
    enabled: open && ownerId !== null,
    retry: false,
    networkMode: "always",
    staleTime: MENTION_SUBJECT_STALE_TIME_MS,
    queryFn: ({ signal }) =>
      unwrap(quietApi.api.subjects.list.$post({ json: {} }, { init: { signal } })).then(
        mentionSubjectsFromListResponse,
      ),
  });
  const loaded = subjectsQuery.data ?? [];
  const subjects = useMemo(() => filterMentionSubjects(loaded, query), [loaded, query]);
  return {
    subjects,
    loading: open && ownerId !== null && subjectsQuery.isPending,
    failed: open && ownerId !== null && subjectsQuery.isError,
  };
}

/** Maps the subjects list response to the picker model, dropping malformed entries. */
function mentionSubjectsFromListResponse(value: unknown): MentionSubject[] {
  if (!value || typeof value !== "object") return [];
  const items = (value as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  return items.flatMap((item): MentionSubject[] => {
    if (!item || typeof item !== "object") return [];
    const subject = item as {
      id?: unknown;
      name?: unknown;
      description?: unknown;
      refs?: unknown;
    };
    if (typeof subject.id !== "string" || typeof subject.name !== "string") return [];
    return [
      {
        id: subject.id,
        name: subject.name,
        description: typeof subject.description === "string" ? subject.description : "",
        refs: Array.isArray(subject.refs) ? subject.refs.flatMap(mentionSubjectRef) : [],
      },
    ];
  });
}

function mentionSubjectRef(value: unknown): MentionSubjectRef[] {
  if (!value || typeof value !== "object") return [];
  const ref = value as {
    mediaId?: unknown;
    url?: unknown;
    mediaType?: unknown;
    width?: unknown;
    height?: unknown;
  };
  if (typeof ref.mediaId !== "string" || !ref.mediaId || typeof ref.url !== "string") return [];
  if (ref.mediaType !== "image" && ref.mediaType !== "video") return [];
  return [
    {
      mediaId: ref.mediaId,
      url: ref.url,
      mediaType: ref.mediaType,
      ...(typeof ref.width === "number" ? { width: ref.width } : {}),
      ...(typeof ref.height === "number" ? { height: ref.height } : {}),
    },
  ];
}
