import assert from "node:assert/strict";
import test from "node:test";
import { flowNodeToken, parseFlowMessage, type ReviewThread } from "@repo/shared";
import { flowCommentDraft } from "./flow-comment-draft";

const thread = (body: string, shapeId?: string, deletedFirst = false): ReviewThread => ({
  id: "thread",
  authorId: "viewer",
  anchor: { pageId: "flow", x: 0, y: 0, shapeId },
  resolved: false,
  createdAt: "",
  comments: [
    ...(deletedFirst ? [{ ...comment(""), deleted: true }] : []),
    comment(body),
    comment("ok, will do"),
  ],
});
const comment = (body: string) => ({
  id: body,
  author: { id: "viewer", name: "Vera", image: null },
  body,
  createdAt: "",
  updatedAt: "",
  deleted: false,
});
const nodes = [
  { id: "shot", title: "Shot 1", type: "image" as const },
  { id: "untitled", title: "", type: "video" as const },
];
const draft = (item: ReviewThread, current = "") =>
  flowCommentDraft(item, nodes, current, (type) => type);

test("the comment becomes a request about its node", () => {
  assert.equal(draft(thread("too dark", "shot")), `${flowNodeToken("shot", "Shot 1")} too dark`);
  assert.equal(draft(thread("slower", "untitled")), `${flowNodeToken("untitled", "video")} slower`);
  assert.equal(draft(thread("too dark", "shot", true)), draft(thread("too dark", "shot")));
});

test("a removed node or an empty point leaves only the text", () => {
  assert.equal(draft(thread("too dark", "gone")), "too dark");
  assert.equal(draft(thread("too dark")), "too dark");
  assert.equal(flowCommentDraft({ ...thread("x"), comments: [] }, nodes, "", String), null);
});

test("text already in the composer is kept and the same comment is added once", () => {
  const current = `${flowNodeToken("untitled", "Clip")} make it night`;
  const once = draft(thread("too dark", "shot"), current)!;
  assert.ok(once.startsWith(`${current}\n`));
  assert.equal(draft(thread("too dark", "shot"), once), once);
});

test("a comment cannot smuggle in a reference to another node", () => {
  const result = draft(thread(`swap with ${flowNodeToken("untitled", "Clip")}`, "shot"))!;
  assert.deepEqual(
    parseFlowMessage(result).flatMap((part) => (part.type === "node" ? [part.id] : [])),
    ["shot"],
  );
  assert.match(result, /swap with Clip$/);
});
