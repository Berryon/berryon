import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import {
  santaCaughtOnCameraAssets,
  santaCaughtOnCameraExamples,
  santaCaughtOnCameraOg,
} from "../../../marketing/data/santa-caught-on-camera-assets";
import { marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { publicPrerenderPaths, publicRouteEntries } from "../../../public-routes";
import SantaCaughtOnCameraPage, { handle, meta } from "./santa-caught-on-camera";

const route = "/santa-caught-on-camera";

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

test("santa-caught-on-camera is an English-only runnable trend page", () => {
  const entry = publicRouteEntries.find((item) => item.id === "santa-caught-on-camera");
  assert.ok(entry);
  assert.equal(entry.path, "santa-caught-on-camera");
  assert.equal(entry.module, "pages/public/santa-caught-on-camera.tsx");
  assert.ok("locales" in entry);
  assert.deepEqual(entry.locales, []);
  assert.deepEqual(handle, { indexable: true });

  assert.ok(publicPrerenderPaths.includes(route));
  for (const locale of ["zh-CN", "ja", "ko"]) {
    assert.equal(publicPrerenderPaths.includes(`/${locale}${route}`), false, locale);
  }

  const html = renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: [route] },
      createElement(SantaCaughtOnCameraPage),
    ),
  );

  assert.match(
    html,
    new RegExp(`<h1[^>]*>\\s*${escapeRegExp("Santa Caught on Camera AI Video")}\\s*</h1>`),
  );
  assert.ok(html.includes('data-testid="santa-caught-on-camera"'));
  assert.match(html, /<main[^>]*id="main-content"[^>]*tabindex="-1"/);
  assert.ok(html.includes('data-testid="santa-caught-on-camera-hero"'));
  assert.ok(html.includes('data-testid="santa-caught-on-camera-steps"'));
  assert.ok(html.includes('data-testid="santa-caught-on-camera-examples"'));
  assert.ok(html.includes('data-testid="santa-caught-on-camera-publishing"'));
  assert.ok(html.includes('data-testid="santa-caught-on-camera-related"'));
  assert.ok(html.includes('id="model-generator"'));
  assert.ok(html.includes('href="#model-generator"'));
  assert.ok(html.includes(">5s<"));
  assert.ok(html.includes(">9:16<"));
  assert.ok(html.includes(">720p<"));
  assert.ok(html.includes("Seedance 2.0"));
  assert.ok(
    html.includes(
      "Use the uploaded photo as the exact room. Keep the same camera position, walls, furniture, Christmas tree, decorations and lighting; do not redesign or move anything. Render it as a fixed high-angle home security camera clip at night: slightly wide lens, soft grainy low-light video, a faint blue-grey cast. Santa Claus in a classic red suit with white fur trim and a full white beard tiptoes in from the side of the frame carrying a sack, kneels to set a wrapped gift down near the tree, then glances up at the camera and raises a finger to his lips. One continuous take, the camera never moves. No other people, no text, no timestamp, no logos, no watermark. Silent clip.",
    ),
  );
  // One required room photo; the presets only switch the camera style.
  assert.equal((html.match(/type="file"/g) ?? []).length, 1);
  assert.ok(html.includes("Your room or front door"));
  for (const preset of ["Living-room camera", "Doorbell camera", "Down the chimney"]) {
    assert.ok(html.includes(preset), preset);
  }

  for (const text of [
    "How it works",
    "Example runs",
    "Make it look like real footage",
    "What is the Santa caught on camera video?",
    "Will it keep my actual room?",
    "Can I put my kids or my family in the clip?",
    "Why does the downloaded file have no sound?",
    "What does one run cost?",
  ]) {
    assert.ok(html.includes(text), text);
  }

  for (const example of santaCaughtOnCameraExamples) {
    assert.ok(html.includes(marketingAssetUrl(example.src)), example.src);
    assert.ok(html.includes(marketingAssetUrl(example.poster)), example.poster);
    assert.ok(html.includes(marketingAssetUrl(example.source)), example.source);
  }
  assert.match(html, /aspect-\[9\/16\]/g);

  for (const href of [
    "/ai-christmas-video",
    "/ai-christmas-photo",
    "/seedance-2-0",
    "/ai-video-generator",
  ]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }

  assert.equal((html.match(/type="application\/ld\+json"/g) ?? []).length, 2);
  assert.ok(html.includes('"@type":"SoftwareApplication"'));
  assert.ok(html.includes('"@type":"FAQPage"'));
  assert.ok(html.includes('"url":"https://berryon.ai/santa-caught-on-camera"'));

  const metadata = meta({ location: { pathname: route } } as Parameters<typeof meta>[0]) ?? [];
  const metaEntries = metadata as Array<Record<string, unknown>>;
  const title = String(metaEntries.find((entry) => typeof entry.title === "string")?.title ?? "");
  assert.equal(title, "Santa Caught on Camera AI: Put Santa in Your Own Home Video | Berryon");
  const serialized = JSON.stringify(metadata);
  assert.ok(serialized.includes('"canonical","href":"https://berryon.ai/santa-caught-on-camera"'));
  assert.ok(serialized.includes('hrefLang":"en"'));
  assert.ok(serialized.includes("/santa-caught-on-camera/living-room-poster.webp"));
  assert.ok(serialized.includes('"name":"description"'));
});

test("santa-caught-on-camera assets stay on the published example paths", () => {
  assert.deepEqual(
    santaCaughtOnCameraExamples.map((example) => example.id),
    ["living-room", "doorbell"],
  );
  assert.equal(santaCaughtOnCameraOg.id, "og");
  for (const example of santaCaughtOnCameraExamples) {
    assert.match(example.src, /^\/santa-caught-on-camera\/[a-z0-9-]+\.mp4$/);
    assert.match(example.poster, /^\/santa-caught-on-camera\/[a-z0-9-]+-poster\.webp$/);
    assert.equal(example.source, `/santa-caught-on-camera/${example.id}-source.webp`);
    assert.equal(example.generated, true);
    assert.ok(example.width > 0 && example.height > 0);
  }
  assert.equal(santaCaughtOnCameraAssets.livingRoom.id, "living-room");
  for (const asset of [...santaCaughtOnCameraExamples, santaCaughtOnCameraOg]) {
    assert.equal(marketingAssetUrl(asset.src).endsWith(asset.src), true, asset.src);
  }
});
