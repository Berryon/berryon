import assert from "node:assert/strict";
import test from "node:test";
import { MARKETING_LOCALES } from "../lib/i18n";
import { componentCopy } from "./locales/components";
import { getLocalizedModelPages } from "./models";
import { seedance20ProofClips, seedance20ProofFacts } from "./seedance-2-0-proof";
import { seedanceComparisons } from "./seedance-comparison";

const serumPattern = /serum|botanical|essence|植物精华|精华瓶|セラム|세럼/i;

test("Seedance 2.0 proof reuses published comparison 2.0 clips only", () => {
  assert.equal(seedance20ProofClips.length, 2);
  assert.deepEqual(
    seedance20ProofClips.map((clip) => clip.id),
    ["volleyball", "pottery"],
  );
  assert.deepEqual(seedance20ProofFacts, {
    model: "Seedance 2.0",
    duration: "15s",
    aspect: "16:9",
    resolution: "720p",
  });

  for (const clip of seedance20ProofClips) {
    const source = seedanceComparisons.find((item) => item.id === clip.id);
    const video = source?.videos.find((candidate) => candidate.model === "2.0");
    assert.ok(source);
    assert.ok(video);
    assert.equal(clip.prompt, source.prompt);
    assert.equal(clip.src, video.src);
    assert.equal(clip.poster, video.poster);
    assert.match(
      clip.src,
      /^https:\/\/img\.berryon\.art\/marketing\/seedance-comparison\/2026-09-16\//,
    );
    assert.match(clip.src, /seedance-2\.0\.mp4$/);
    assert.match(clip.poster, /seedance-2\.0\.jpg$/);
    assert.equal(clip.src.includes("seedance-2.5"), false);
    assert.equal(
      serumPattern.test(`${clip.id}\n${clip.prompt}\n${clip.src}\n${clip.poster}`),
      false,
    );
  }
});

test("Seedance 2.0 page copy stays serum-free across locales", () => {
  for (const locale of MARKETING_LOCALES) {
    const page = getLocalizedModelPages(locale).find((item) => item.slug === "seedance-2-0");
    const proof = componentCopy[locale].modelPage.seedanceProof;
    assert.ok(page);
    assert.equal(page.relatedPrompts.length, 0);
    const blob = `${JSON.stringify(page)}\n${JSON.stringify(proof)}`;
    assert.equal(serumPattern.test(blob), false, `${locale} Seedance 2.0 copy leaked serum`);
    assert.equal(blob.includes("cinematic-motion-test"), false);
    assert.ok(proof.clips.volleyball.videoLabel.includes("Seedance 2.0"));
    assert.ok(proof.clips.pottery.videoLabel.includes("Seedance 2.0"));
  }
});
