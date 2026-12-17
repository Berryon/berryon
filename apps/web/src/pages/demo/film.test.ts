import assert from "node:assert/strict";
import test from "node:test";
import { getNodeFlowTimelineSubtitleCues } from "../../lib/node-flow-timeline";
import { captionFor, connect, filmPlan, move, starter } from "./film";

test("guest film exports follow caption connections, order and trim points", () => {
  const film = starter(false);
  film.captions[0].text = "Edited";
  film.shots[0].start = 0.5;
  film.shots[1].end = 2;
  const edited = move(connect(connect(film, null, "one"), "a", "two"), "two", -1);
  const plan = filmPlan(edited, () => assert.fail("no local file expected"));
  assert.equal(plan.totalSeconds, 4.5);
  assert.deepEqual(
    plan.shots.map((s) => [s.nodeId, s.trimStart, s.trimEnd, s.narration]),
    [
      ["two", 0, 2, "Edited"],
      ["one", 0.5, 3, ""],
    ],
  );
  assert.equal(getNodeFlowTimelineSubtitleCues(plan).length, 1);
  assert.equal(captionFor(film, film.shots[1]), "A new world rises.");
  assert.equal(connect(film, "one", "two"), film);
  assert.equal(move(film, "one", -1), film);
});
test("guest export resolves media and narration from the local files", () => {
  const film = starter(true);
  const shot = film.shots[0];
  shot.voice = new File(["audio"], "voice.mp3");
  shot.clip = new File(["clip"], "local.mp4");
  film.quality = "1080p";
  film.music = "none";
  const plan = filmPlan(film, (file) => `blob:${file.name}`);
  assert.equal(plan.shots[0].mediaUrl, "blob:local.mp4");
  assert.equal(plan.shots[0].voiceoverUrl, "blob:voice.mp3");
  assert.equal(plan.shots[1].mediaUrl, "/playground/orbit-2.mp4");
  assert.equal(plan.exportQuality, "1080p");
  assert.equal(plan.audio.musicTrack, "none");
});
