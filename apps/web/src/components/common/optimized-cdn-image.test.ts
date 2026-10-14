import assert from "node:assert/strict";
import test from "node:test";
import { marketingAssets, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { CdnImage } from "./cdn-image";
import { CdnMediaPreview, OptimizedCdnImage, VideoPosterImage } from "./optimized-cdn-image";

function renderForwardRefComponent(component: unknown, props: Record<string, unknown>) {
  return (
    component as { render: (props: Record<string, unknown>, ref: unknown) => unknown }
  ).render(props, null) as { type: unknown; props: Record<string, unknown> };
}

test("OptimizedCdnImage renders through CdnImage with a transformed src", () => {
  const element = renderForwardRefComponent(OptimizedCdnImage, {
    src: "https://img.berryon.art/projects/p/images/a.png",
    preset: "assetCard",
    alt: "Asset",
    className: "h-full w-full object-cover",
    loading: "lazy",
    draggable: false,
  });

  assert.equal(element.type, CdnImage);
  assert.equal(
    element.props.src,
    "https://img.berryon.art/cdn-cgi/image/width=640,height=640,fit=crop,gravity=auto,format=auto,quality=82,metadata=none,onerror=redirect/projects/p/images/a.png",
  );
  assert.equal(element.props.alt, "Asset");
  assert.equal(element.props.className, "h-full w-full object-cover");
  assert.equal(element.props.loading, "lazy");
  assert.equal(element.props.draggable, false);
});

test("VideoPosterImage renders through CdnImage with a media frame src", () => {
  const element = renderForwardRefComponent(VideoPosterImage, {
    src: "https://img.berryon.art/projects/p/videos/v.mp4",
    preset: "thumb",
    alt: "",
  });

  assert.equal(element.type, CdnImage);
  assert.equal(
    element.props.src,
    "https://img.berryon.art/cdn-cgi/media/mode=frame,time=1s,width=160,height=160,fit=cover,format=jpg/https://img.berryon.art/projects/p/videos/v.mp4",
  );
});

test("public asset aliases resolve before display transforms while originals remain canonical", () => {
  const src = "/home-proof/perfume.webp";
  const original = marketingAssetUrl(src);
  const element = renderForwardRefComponent(OptimizedCdnImage, {
    src,
    preset: "previewCard",
    alt: "Perfume",
  });
  const { origin, pathname } = new URL(original);
  assert.equal(
    element.props.src,
    `${origin}/cdn-cgi/image/width=640,fit=scale-down,format=auto,quality=82,metadata=none,onerror=redirect${pathname}`,
  );
  assert.equal(marketingAssetUrl(src), original);
  assert.equal(marketingAssets[src].url, original);

  const disabled = renderForwardRefComponent(OptimizedCdnImage, {
    src,
    preset: "previewCard",
    transformsEnabled: false,
  });
  assert.equal(disabled.props.src, original);
});

test("optimized media components preserve non-transformable sources", () => {
  const image = renderForwardRefComponent(OptimizedCdnImage, {
    src: "https://example.com/a.png",
    preset: "assetCard",
  });
  const poster = renderForwardRefComponent(VideoPosterImage, {
    src: "https://example.com/v.mp4",
    preset: "assetCard",
  });

  assert.equal(image.props.src, "https://example.com/a.png");
  assert.equal(poster.props.src, "https://example.com/v.mp4");
});

test("CdnMediaPreview uses video poster transforms for explicit video media", () => {
  const element = renderForwardRefComponent(CdnMediaPreview, {
    src: "https://img.berryon.art/projects/p/videos/v.mp4",
    mediaType: "video",
    imagePreset: "projectCard",
    videoPreset: "assetCard",
    alt: "Project",
  });

  assert.equal(element.type, CdnImage);
  assert.equal(
    element.props.src,
    "https://img.berryon.art/cdn-cgi/media/mode=frame,time=1s,width=640,height=640,fit=cover,format=jpg/https://img.berryon.art/projects/p/videos/v.mp4",
  );
});

test("CdnMediaPreview falls back to URL extension when media type is missing", () => {
  const element = renderForwardRefComponent(CdnMediaPreview, {
    src: "https://img.berryon.art/projects/p/videos/v.mp4",
    imagePreset: "projectCard",
    videoPreset: "assetCard",
    alt: "Project",
  });

  assert.equal(element.type, CdnImage);
  assert.equal(
    element.props.src,
    "https://img.berryon.art/cdn-cgi/media/mode=frame,time=1s,width=640,height=640,fit=cover,format=jpg/https://img.berryon.art/projects/p/videos/v.mp4",
  );
});
