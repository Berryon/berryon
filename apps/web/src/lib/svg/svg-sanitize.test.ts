import assert from "node:assert/strict";
import test, { after } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const prevParser = globalThis.DOMParser;
const prevSerializer = globalThis.XMLSerializer;
globalThis.DOMParser = dom.window.DOMParser as unknown as typeof DOMParser;
globalThis.XMLSerializer = dom.window.XMLSerializer as unknown as typeof XMLSerializer;

const { sanitizeSvgDocument } = await import("./svg-sanitize");

after(() => {
  globalThis.DOMParser = prevParser;
  globalThis.XMLSerializer = prevSerializer;
  dom.restore();
});

test("sanitizeSvgDocument strips XSS vectors while preserving safe paths and live text", () => {
  const dirty = `<svg viewBox="0 0 1000 800" onload="alert(1)">&#xA;
    <script>alert(2)</script>
    <foreignObject><div>evil</div></foreignObject>
    <rect width="1000" height="800" fill="#F6F3EC" onclick="evil()" />
    <text x="50" y="100" font-family="&#39;Noto Sans SC&#39;" fill="#111">你好世界</text>
    <image href="https://evil.example/leak.png" width="10" height="10" />
    <use href="#good-ref" />
    <use href="https://evil.example/a.svg#x" />
  </svg>`;

  const clean = sanitizeSvgDocument(dirty);
  assert.ok(clean);
  assert.equal(clean.width, 1000);
  assert.equal(clean.height, 800);
  assert.ok(!clean.svgText.includes("<script"));
  assert.ok(!clean.svgText.includes("<foreignObject"));
  assert.ok(!clean.svgText.includes("onload"));
  assert.ok(!clean.svgText.includes("onclick"));
  assert.ok(!clean.svgText.includes("https://evil.example"));
  assert.ok(clean.svgText.includes("你好世界"));
  assert.ok(clean.svgText.includes('href="#good-ref"'));
});

test("sanitizeSvgDocument rejects non-svg content", () => {
  assert.equal(sanitizeSvgDocument("<div>not svg</div>"), null);
  assert.equal(sanitizeSvgDocument(""), null);
});

test("Inkvec radial gradients preserve their color space, geometry and half-pixel viewBox", () => {
  const clean = sanitizeSvgDocument(`<svg viewBox="-0.5 -0.5 512 512">
    <defs><radialGradient id="g" color-interpolation="linearRGB" gradientTransform="scale(2)" fx=".25" fy=".75" fr=".1" spreadMethod="pad"/></defs>
    <path d="M0 0" fill="url(#g)" shape-rendering="geometricPrecision" vector-effect="non-scaling-stroke"/>
  </svg>`);
  assert.ok(clean);
  assert.deepEqual([clean.width, clean.height], [512, 512]);
  for (const attribute of [
    'viewBox="-0.5 -0.5 512 512"',
    'color-interpolation="linearRGB"',
    'gradientTransform="scale(2)"',
    'fx=".25"',
    'fy=".75"',
    'fr=".1"',
    'spreadMethod="pad"',
    'shape-rendering="geometricPrecision"',
    'vector-effect="non-scaling-stroke"',
  ]) {
    assert.ok(clean.svgText.includes(attribute), attribute);
  }
});

test("sanitizeSvgDocument keeps quoted local url(#id) paint refs while stripping external ones", () => {
  const clean = sanitizeSvgDocument(`<svg viewBox="0 0 64 64">
    <defs><linearGradient id="g"><stop offset="0" stop-color="#111"/></linearGradient></defs>
    <path d="M0 0h64v64H0z" fill="url('#g')" stroke="url('https://evil.example/g')"/>
  </svg>`);
  assert.ok(clean);
  assert.ok(clean.svgText.includes("fill=\"url('#g')\""));
  assert.doesNotMatch(clean.svgText, /evil\.example/);
});
