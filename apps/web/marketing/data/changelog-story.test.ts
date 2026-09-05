import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { story as releaseStory } from "./changelog-entries/v0-24-0-midjourney-and-seedream";
import { type EntryModule, loadChangelogEntries } from "./changelog-loader";
import {
  type ChangelogStory,
  getLocalizedStoryText,
  getStoryAssetPaths,
  getStoryImages,
} from "./changelog-story";

const localizedText = {
  en: "English",
  zhCN: "简体中文",
};

const story: ChangelogStory = {
  lead: {
    src: "/images/changelog/lead.webp",
    srcSet: "/images/changelog/lead-800.webp 800w, /images/changelog/lead.webp 1200w",
    sizes: "(min-width: 768px) 52rem, 100vw",
    width: 1200,
    height: 800,
    alt: localizedText,
  },
  sections: [
    {
      kind: "gallery",
      eyebrow: localizedText,
      title: localizedText,
      body: localizedText,
      images: [
        {
          src: "/images/changelog/gallery.webp",
          width: 800,
          height: 800,
          alt: localizedText,
          caption: localizedText,
        },
      ],
    },
    {
      kind: "workflow",
      eyebrow: localizedText,
      title: localizedText,
      body: localizedText,
      steps: [
        {
          label: localizedText,
          image: {
            src: "/images/changelog/workflow.webp",
            width: 800,
            height: 800,
            alt: localizedText,
          },
        },
      ],
    },
    {
      kind: "comparison",
      eyebrow: localizedText,
      title: localizedText,
      body: localizedText,
      before: {
        src: "/images/changelog/before.webp",
        width: 800,
        height: 800,
        alt: localizedText,
      },
      after: {
        src: "/images/changelog/after.webp",
        width: 800,
        height: 800,
        alt: localizedText,
      },
      beforeLabel: localizedText,
      afterLabel: localizedText,
      ariaLabel: localizedText,
    },
  ],
  cta: localizedText,
};

test("localizes story copy to Chinese only for zh-CN", () => {
  assert.equal(getLocalizedStoryText(localizedText, "zh-CN"), "简体中文");
  assert.equal(getLocalizedStoryText(localizedText, "en"), "English");
  assert.equal(getLocalizedStoryText(localizedText, "ja"), "English");
  assert.equal(getLocalizedStoryText(localizedText, "ko"), "English");
});

test("collects every public asset path, including responsive sources", () => {
  assert.deepEqual(getStoryAssetPaths(story), [
    "/images/changelog/lead.webp",
    "/images/changelog/lead-800.webp",
    "/images/changelog/gallery.webp",
    "/images/changelog/workflow.webp",
    "/images/changelog/before.webp",
    "/images/changelog/after.webp",
  ]);
});

test("loads rich and legacy changelog modules without changing sort order", () => {
  const modules: Record<string, EntryModule> = {
    "./changelog-entries/v0.23.15.ts": {
      meta: {
        version: "v0.23.15",
        date: "2026-07-14",
        title: "Legacy",
        titleZh: "旧条目",
      },
      body: "Legacy body",
      bodyZh: "旧正文",
    },
    "./changelog-entries/v0.24.0.ts": {
      meta: {
        version: "v0.24.0",
        date: "2026-07-14",
        title: "Rich",
        titleZh: "富条目",
      },
      body: "Rich body",
      bodyZh: "富正文",
      story,
    },
    "./changelog-entries/v0.23.16.ts": {
      meta: {
        version: "v0.23.16",
        date: "2026-07-13",
        title: "Older",
        titleZh: "更早条目",
      },
      body: "Older body",
      bodyZh: "更早正文",
    },
  };

  const entries = loadChangelogEntries(modules);

  assert.deepEqual(
    entries.map((entry) => entry.meta.version),
    ["v0.24.0", "v0.23.15", "v0.23.16"],
  );
  assert.equal(entries[0]?.story, story);
  assert.equal(entries[1]?.story, undefined);
});

function readWebpDimensions(filePath: string): { width: number; height: number } {
  const buffer = readFileSync(filePath);
  assert.equal(buffer.toString("ascii", 0, 4), "RIFF");
  assert.equal(buffer.toString("ascii", 8, 12), "WEBP");

  const chunkType = buffer.toString("ascii", 12, 16);
  if (chunkType === "VP8X") {
    return {
      width: buffer.readUIntLE(24, 3) + 1,
      height: buffer.readUIntLE(27, 3) + 1,
    };
  }

  const marker = buffer.indexOf(Buffer.from([0x9d, 0x01, 0x2a]));
  assert.notEqual(marker, -1, `Unsupported WebP encoding in ${filePath}`);
  return {
    width: buffer.readUInt16LE(marker + 3) & 0x3fff,
    height: buffer.readUInt16LE(marker + 5) & 0x3fff,
  };
}

test("ships every v0.24.0 story asset at its declared dimensions", () => {
  const publicRoot = path.resolve(import.meta.dirname, "../../public");

  for (const assetPath of getStoryAssetPaths(releaseStory)) {
    const filePath = path.join(publicRoot, assetPath.replace(/^\//, ""));
    assert.equal(existsSync(filePath), true, `Missing changelog asset: ${assetPath}`);
  }

  for (const image of getStoryImages(releaseStory)) {
    const filePath = path.join(publicRoot, image.src.replace(/^\//, ""));
    assert.deepEqual(readWebpDimensions(filePath), {
      width: image.width,
      height: image.height,
    });
  }
});
