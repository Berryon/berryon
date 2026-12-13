import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { useAccountDraft } from "./use-account-draft";

const dom = installDomTestGlobals();
const { act, cleanup, renderHook } = await import("@testing-library/react");
afterEach(cleanup);
after(() => dom.restore());

const profile = { name: "Sam", handle: "sam", bio: "old", website: "https://example.com" };

test("timezone refetch and failed save preserve edits including cleared fields", () => {
  const { result, rerender } = renderHook((props) => useAccountDraft(props.profile, props.saving), {
    initialProps: { profile, saving: false },
  });
  act(() => {
    result.current.edit("handle", "new_handle");
    result.current.edit("bio", "draft bio");
    result.current.edit("website", "");
  });
  rerender({ profile: { ...profile, name: "Sam Smith" }, saving: true });
  const expected = { name: "Sam Smith", handle: "new_handle", bio: "draft bio", website: "" };
  assert.deepEqual(result.current.values, expected);
  rerender({ profile: { ...profile, name: "Sam Smith" }, saving: false });
  assert.deepEqual(result.current.values, expected);
});

test("successful save releases submitted edits and keeps typing during the request", () => {
  const { result, rerender } = renderHook((props) => useAccountDraft(props.profile, props.saving), {
    initialProps: { profile, saving: false },
  });
  act(() => {
    result.current.edit("name", "  Sam Smith  ");
    result.current.edit("bio", "submitted");
  });
  const finish = result.current.markSaved;
  rerender({ profile, saving: true });
  act(() => result.current.edit("bio", "old"));
  const saved = { ...profile, name: "Sam Smith", bio: "submitted" };
  rerender({ profile: saved, saving: false });
  act(finish);
  assert.deepEqual(result.current.values, { ...saved, bio: "old" });
});
