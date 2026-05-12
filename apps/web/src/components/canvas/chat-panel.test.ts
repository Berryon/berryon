import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

test("chat panel keeps composer visually separated from the message stream", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel.tsx"), "utf8");

  assert.match(source, /import \{ ChatPanelComposer \} from "\.\/chat-panel-composer"/);
  assert.match(source, /import \{ ChatPanelContent \} from "\.\/chat-panel-content"/);
  assert.match(source, /<ChatPanelContent \/>/);
  assert.match(source, /<ChatPanelComposer(?:\s+[^>]*)?\/>/);
  assert.match(source, /border-t border-border\/80/);
  assert.match(source, /hsl\(var\(--background\)\/0\.12\)/);
});

test("chat panel composer exposes stronger chat affordances", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-composer.tsx"), "utf8");

  assert.match(source, /localStorage/);
  assert.match(source, /chat\.composerHint/);
  assert.match(source, /chat\.composerHintNewline/);
  assert.match(source, /chat\.selectedContextLabel/);
  assert.match(source, /autoFocus|focus\(\)/);
});

test("chat panel content exposes actionable empty-state prompts and clearer message hierarchy", () => {
  const source = readFileSync(resolve(import.meta.dirname, "chat-panel-content.tsx"), "utf8");

  assert.match(source, /chat\.starterPromptCreate/);
  assert.match(source, /chat\.starterPromptSelection/);
  assert.match(source, /chat\.starterPromptIdeas/);
  assert.match(source, /setComposerDraft|onStarterPrompt/);
  assert.match(source, /max-w-\[80%\]|max-w-\[78%\]/);
});

test("chat panel surfaces clearer working and retry feedback", () => {
  const composerSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-composer.tsx"),
    "utf8",
  );
  const contentSource = readFileSync(
    resolve(import.meta.dirname, "chat-panel-content.tsx"),
    "utf8",
  );

  assert.match(composerSource, /chat\.workingLabel/);
  assert.match(composerSource, /chat\.stopGenerationHint/);
  assert.match(contentSource, /chat\.retryAction/);
  assert.match(contentSource, /chat\.errorStateLabel/);
});
