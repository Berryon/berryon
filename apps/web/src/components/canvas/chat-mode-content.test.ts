import assert from "node:assert/strict";
import test from "node:test";
import { CHAT_MODE_CONTENT, getChatModePlaceholderKey } from "./chat-mode-content";

test("each composer mode owns distinct empty-state content and four visual cover starters", () => {
  assert.deepEqual(
    Object.values(CHAT_MODE_CONTENT).map((content) => content.contentKey),
    ["agent", "image", "video"],
  );

  for (const content of Object.values(CHAT_MODE_CONTENT)) {
    assert.equal(content.starterPromptKeys.length, 4);
    for (const key of content.starterPromptKeys) {
      assert.match(content.starterCovers[key] ?? "", /^https:\/\//);
    }
  }
});

test("placeholder keys follow both composer mode and canvas selection state", () => {
  assert.equal(
    getChatModePlaceholderKey("agent", false),
    "chat.modeContent.agent.placeholderDefault",
  );
  assert.equal(
    getChatModePlaceholderKey("generate-image", true),
    "chat.modeContent.image.placeholderWithSelection",
  );
  assert.equal(
    getChatModePlaceholderKey("generate-video", false),
    "chat.modeContent.video.placeholderDefault",
  );
});
