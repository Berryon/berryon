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

test("Seedance 2.0 SERP titles sell the published clips", () => {
  const en = getLocalizedModelPages("en").find((item) => item.slug === "seedance-2-0");
  const zh = getLocalizedModelPages("zh-CN").find((item) => item.slug === "seedance-2-0");
  assert.ok(en);
  assert.ok(zh);
  assert.equal(en.seo.title, "Seedance 2.0: Try Volleyball & Pottery 15s | Berryon");
  assert.equal(zh.seo.title, "Seedance 2.0：试排球与陶艺 15 秒成片 | Berryon");
  for (const title of [en.seo.title, zh.seo.title]) {
    const beforeBrand = title.split("|")[0]?.trim() ?? "";
    assert.ok(beforeBrand.length > 0 && beforeBrand.length <= 60, title);
  }
  assert.ok(en.seo.description.length <= 160);
  assert.match(en.seo.description, /^Try /);
  assert.match(zh.seo.description, /试用/);
  for (const description of [en.seo.description, zh.seo.description]) {
    assert.match(description, /720p/);
    assert.match(description, /16:9/);
    assert.match(description, /2\.0 Fast|2\.0 或 2\.0 Fast/);
  }
  assert.match(en.seo.description, /volleyball rally/i);
  assert.match(en.seo.description, /pottery studio/i);
  assert.match(en.seo.description, /15s/);
  assert.match(zh.seo.description, /排球/);
  assert.match(zh.seo.description, /陶艺/);
  assert.match(zh.seo.description, /15 秒/);
  assert.match(en.title, /volleyball/i);
  assert.match(en.title, /pottery/i);
  assert.match(zh.title, /排球/);
  assert.match(zh.title, /陶艺/);

  const ja = getLocalizedModelPages("ja").find((item) => item.slug === "seedance-2-0");
  const ko = getLocalizedModelPages("ko").find((item) => item.slug === "seedance-2-0");
  assert.ok(ja);
  assert.ok(ko);
  assert.equal(ja.seo.title, "Seedance 2.0：バレーと陶芸の15秒を試す | Berryon");
  assert.equal(ko.seo.title, "Seedance 2.0: 배구·도예 15초 클립 시험 | Berryon");
  assert.match(ja.title, /バレー/);
  assert.match(ja.title, /陶芸/);
  assert.match(ko.title, /배구/);
  assert.match(ko.title, /도예/);
  assert.match(ja.seo.description, /試す/);
  assert.match(ko.seo.description, /시험/);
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
