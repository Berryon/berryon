import assert from "node:assert/strict";
import test from "node:test";
import { marketingAssets, marketingAssetUrl } from "../../../marketing/lib/marketing-assets";
import { CdnImage } from "./cdn-image";
import { OptimizedCdnImage } from "./optimized-cdn-image";

function renderForwardRefComponent(component: unknown, props: Record<string, unknown>) {
  return (
    component as { render: (props: Record<string, unknown>, ref: unknown) => unknown }
  ).render(props, null) as { type: unknown; props: Record<string, unknown> };
}

test("OptimizedCdnImage renders through CdnImage with a transformed src", () => {
  const element = renderForwardRefComponent(OptimizedCdnImage, {
    src: "https://img.berryon.ai/projects/p/images/a.png",
    preset: "assetCard",
    alt: "Asset",
    className: "h-full w-full object-cover",
    loading: "lazy",
    draggable: false,
  });

  assert.equal(element.type, CdnImage);
  assert.equal(
    element.props.src,
    "https://img.berryon.ai/cdn-cgi/image/width=640,height=640,fit=crop,gravity=auto,format=auto,quality=82,metadata=none,onerror=redirect/projects/p/images/a.png",
  );
  assert.equal(element.props.alt, "Asset");
  assert.equal(element.props.className, "h-full w-full object-cover");
  assert.equal(element.props.loading, "lazy");
  assert.equal(element.props.draggable, false);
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

test("optimized images preserve non-transformable sources", () => {
  const image = renderForwardRefComponent(OptimizedCdnImage, {
    src: "https://example.com/a.png",
    preset: "assetCard",
  });

  assert.equal(image.props.src, "https://example.com/a.png");
});

test("responsive skill images emit two CDN widths only when the original can be resized", () => {
  const props = {
    src: "/etching/owl-after.webp",
    preset: "previewSmall",
    largerPreset: "previewCard",
  };
  const { props: image } = renderForwardRefComponent(OptimizedCdnImage, props);
  assert.match(
    String(image.src),
    /^https:\/\/img\.berryon\.ai\/cdn-cgi\/image\/width=320,fit=scale-down,/,
  );
  assert.equal(
    image.srcSet,
    `${image.src} 320w, ${String(image.src).replace("width=320", "width=640")} 640w`,
  );
  const disabled = renderForwardRefComponent(OptimizedCdnImage, {
    ...props,
    transformsEnabled: false,
  });
  assert.equal(disabled.props.srcSet, undefined);
});
