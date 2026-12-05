import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { getImageModelConfig } from "@repo/shared";
import { getMidjourneySettingsVisibility, updateMidjourneyHd } from "./midjourney-settings";

const settingsSource = readFileSync(
  resolve(import.meta.dirname, "midjourney-settings.tsx"),
  "utf8",
);

test("Midjourney settings expose version capabilities and reference-only strength", () => {
  assert.deepEqual(getMidjourneySettingsVisibility(getImageModelConfig("midjourney-v8.2"), false), {
    hd: true,
    raw: true,
    referenceStrength: false,
  });
  assert.deepEqual(getMidjourneySettingsVisibility(getImageModelConfig("midjourney-v7"), true), {
    hd: false,
    raw: true,
    referenceStrength: true,
  });
});

test("HD toggle keeps provider flag and UI resolution in sync", () => {
  assert.deepEqual(updateMidjourneyHd({ hd: false, raw: true, referenceStrength: 1.4 }, true), {
    options: { hd: true, raw: true, referenceStrength: 1.4 },
    imageSize: "2K",
  });
  assert.deepEqual(updateMidjourneyHd({ hd: true, raw: true, referenceStrength: 1.4 }, false), {
    options: { hd: false, raw: true, referenceStrength: 1.4 },
    imageSize: "1K",
  });
});

test("Midjourney settings use the shared Switch primitive", () => {
  assert.match(settingsSource, /@\/components\/ui\/switch/);
  assert.match(settingsSource, /<Switch/);
  assert.match(settingsSource, /onCheckedChange=\{onChange\}/);
  assert.doesNotMatch(settingsSource, /role="switch"/);
  assert.doesNotMatch(settingsSource, /translate-x-\[18px\]/);
});
