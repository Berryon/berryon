import assert from "node:assert/strict";
import test from "node:test";
import {
  filterMentionSubjects,
  MENTION_SUBJECT_MAX_PARTS,
  type MentionSubject,
  type MentionSubjectRef,
  mentionSubjectParts,
  mentionSubjectsQueryKey,
  normalizeMentionSubjectCreateName,
} from "./mention-subject.ts";

function ref(
  mediaId: string,
  mediaType: MentionSubjectRef["mediaType"] = "image",
  extra: Partial<MentionSubjectRef> = {},
): MentionSubjectRef {
  return {
    mediaId,
    url: `https://img.berryon.art/${mediaId}.png`,
    mediaType,
    ...extra,
  };
}

function subject(
  id: string,
  refs: MentionSubjectRef[],
  name = `Subject ${id}`,
  description = "",
): MentionSubject {
  return { id, name, description, refs };
}

test("mentionSubjectParts keeps only image refs in their original order", () => {
  const parts = mentionSubjectParts(
    subject("s1", [
      ref("image-1"),
      ref("video-1", "video"),
      ref("image-2"),
      ref("video-2", "video"),
      ref("image-3"),
    ]),
  );
  assert.deepEqual(
    parts.map((part) => part.assetId),
    ["image-1", "image-2", "image-3"],
  );
});

test("mentionSubjectParts deduplicates by mediaId and keeps the first occurrence", () => {
  const parts = mentionSubjectParts(
    subject("s1", [
      ref("first", "image", { width: 100, height: 200 }),
      ref("second"),
      ref("first", "image", { width: 999, height: 999 }),
    ]),
  );
  assert.deepEqual(parts, [
    {
      assetId: "first",
      title: "Subject s1",
      media: { url: "https://img.berryon.art/first.png", width: 100, height: 200 },
      previewUrl: "https://img.berryon.art/first.png",
    },
    {
      assetId: "second",
      title: "Subject s1",
      media: { url: "https://img.berryon.art/second.png" },
      previewUrl: "https://img.berryon.art/second.png",
    },
  ]);
});

test("mentionSubjectParts caps image parts at the frozen limit", () => {
  const refs = Array.from({ length: MENTION_SUBJECT_MAX_PARTS + 5 }, (_, index) =>
    ref(`image-${index}`),
  );
  const parts = mentionSubjectParts(subject("s1", refs));
  assert.equal(MENTION_SUBJECT_MAX_PARTS, 12);
  assert.equal(parts.length, 12);
  assert.deepEqual(
    parts.map((part) => part.assetId),
    Array.from({ length: 12 }, (_, index) => `image-${index}`),
  );
});

test("mentionSubjectParts skips videos before applying the cap", () => {
  const refs: MentionSubjectRef[] = [];
  for (let index = 0; index < 10; index += 1) {
    refs.push(index % 2 === 0 ? ref(`image-${index}`) : ref(`video-${index}`, "video"));
  }
  const parts = mentionSubjectParts(subject("s1", refs));
  assert.equal(parts.length, 5);
  assert.deepEqual(
    parts.map((part) => part.assetId),
    ["image-0", "image-2", "image-4", "image-6", "image-8"],
  );
});

test("mentionSubjectParts uses the subject name as title and the ref url as preview", () => {
  const parts = mentionSubjectParts(
    subject("s1", [ref("only", "image", { width: 640, height: 480 })], "Product hero", "desc"),
  );
  assert.deepEqual(parts, [
    {
      assetId: "only",
      title: "Product hero",
      media: { url: "https://img.berryon.art/only.png", width: 640, height: 480 },
      previewUrl: "https://img.berryon.art/only.png",
    },
  ]);
});

test("mentionSubjectParts tolerates empty and malformed data", () => {
  assert.deepEqual(mentionSubjectParts(subject("empty", [])), []);
  assert.deepEqual(mentionSubjectParts(null as unknown as MentionSubject), []);
  assert.deepEqual(
    mentionSubjectParts({
      id: "broken",
      name: "Broken",
      description: "",
      refs: [
        ref("missing-url", "image", { url: "" }),
        ref("", "image"),
        { mediaId: "bad-type", url: "https://img.berryon.art/x.png", mediaType: "gif" } as never,
        null as unknown as MentionSubjectRef,
        ref("valid"),
      ],
    }).map((part) => part.assetId),
    ["valid"],
  );
});

test("mentionSubjectParts does not mutate the subject or its refs", () => {
  const refs = [ref("a", "image", { width: 10 }), ref("b", "video")];
  const input = subject("s1", refs, "Frozen", "desc");
  const snapshot = structuredClone(input);
  Object.freeze(refs[0]);
  Object.freeze(refs[1]);
  Object.freeze(refs);
  Object.freeze(input);
  mentionSubjectParts(input);
  assert.deepEqual(input, snapshot);
  assert.deepEqual(
    mentionSubjectParts(input),
    mentionSubjectParts(subject("s1", snapshot.refs, "Frozen", "desc")),
  );
});

test("filterMentionSubjects returns every subject for an empty or whitespace query", () => {
  const subjects = [subject("a", [], "Alpha", "first"), subject("b", [], "Beta", "second")];
  const snapshot = structuredClone(subjects);
  assert.deepEqual(filterMentionSubjects(subjects, ""), subjects);
  assert.deepEqual(filterMentionSubjects(subjects, "   "), subjects);
  assert.deepEqual(subjects, snapshot);
});

test("filterMentionSubjects matches name or description case-insensitively", () => {
  const subjects = [
    subject("a", [], "Golden Retriever", "A friendly dog"),
    subject("b", [], "Studio backdrop", "NEUTRAL seamless paper"),
    subject("c", [], "City skyline", "Night lights"),
  ];
  assert.deepEqual(
    filterMentionSubjects(subjects, "golden").map((item) => item.id),
    ["a"],
  );
  assert.deepEqual(
    filterMentionSubjects(subjects, "SEAMLESS").map((item) => item.id),
    ["b"],
  );
  assert.deepEqual(
    filterMentionSubjects(subjects, "  dog ").map((item) => item.id),
    ["a"],
  );
  assert.deepEqual(
    filterMentionSubjects(subjects, "night lights").map((item) => item.id),
    ["c"],
  );
  assert.deepEqual(filterMentionSubjects(subjects, "missing term"), []);
});

test("filterMentionSubjects preserves match order and never mutates the input", () => {
  const subjects = [
    subject("first", [], "Red car", ""),
    subject("second", [], "Blue car", ""),
    subject("third", [], "Red bus", ""),
  ];
  const snapshot = structuredClone(subjects);
  Object.freeze(subjects);
  const filtered = filterMentionSubjects(subjects, "red");
  assert.deepEqual(
    filtered.map((item) => item.id),
    ["first", "third"],
  );
  assert.deepEqual(subjects, snapshot);
});

test("mentionSubjectsQueryKey scopes the cache by owner id", () => {
  assert.deepEqual(mentionSubjectsQueryKey("user-a"), ["subjects", "mention", "user-a"]);
  assert.deepEqual(mentionSubjectsQueryKey("user-b"), ["subjects", "mention", "user-b"]);
  assert.deepEqual(mentionSubjectsQueryKey(null), ["subjects", "mention", null]);
  assert.notDeepEqual(mentionSubjectsQueryKey("user-a"), mentionSubjectsQueryKey("user-b"));
});

test("subject create prefill trims, collapses whitespace and caps the name", () => {
  assert.equal(normalizeMentionSubjectCreateName("  产品   主角  "), "产品 主角");
  assert.equal(normalizeMentionSubjectCreateName(""), "");
  assert.equal(normalizeMentionSubjectCreateName("   "), "");
  assert.equal(normalizeMentionSubjectCreateName("x".repeat(120)).length, 80);
});
