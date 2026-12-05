import assert from "node:assert/strict";
import test from "node:test";
import {
  applyBrandKitExtraction,
  buildBrandContextForAgent,
  buildReferenceStrategy,
  createDraftBrandBrief,
  getBrandBindingStatus,
  mergeBrandPromptPrefix,
  normalizeBrandBrief,
  shouldRedirectToBrandSetup,
} from "./brand-brief";

const projectId = "00000000-0000-0000-0000-000000000001";

function makeReadyBrief() {
  const draft = createDraftBrandBrief(projectId);
  return {
    ...draft,
    status: "ready" as const,
    identity: {
      name: "Luma Skin",
      positioning: "Premium clinical skincare",
      audience: "Young professional women",
      personality: ["premium", "clinical"],
    },
    visualDirection: {
      keywords: ["premium", "clean"],
      styleSummary: "Warm off-white, restrained black typography",
      primaryColors: [{ name: "Warm white", hex: "#F8F5EF", usage: "background" }],
      secondaryColors: [{ name: "Sage", hex: "#9EB7AA", usage: "accent" }],
      neutralColors: [{ name: "Ink", hex: "#09090B", usage: "text" }],
      typography: {
        primaryFontId: "inter" as const,
        fontFamilies: ["Inter"],
        personality: "Modern sans-serif",
        hierarchyNotes: "Medium weight headings",
        headlineFont: "Inter Display",
        bodyFont: "Inter",
        numericFont: "Inter",
      },
      graphicLanguage: {
        shapes: ["soft rectangles"],
        iconStyle: "fine line icons",
        textureNotes: "smooth clinical surfaces",
        illustrationStyle: "minimal product diagrams",
      },
      layoutSystem: {
        preferredFormats: ["Taobao detail image", "4:5 social post"],
        composition: "large product image with editorial whitespace",
        density: "medium",
        logoPlacement: "top left or closing frame",
      },
    },
    voice: {
      tone: ["precise", "calm"],
      commonWords: ["clinical", "restorative"],
      forbiddenWords: ["cheap"],
      headlineStyle: "short benefit-led headlines",
      ctaStyle: "direct but restrained",
    },
    references: [
      {
        id: "logo-ref",
        type: "logo" as const,
        url: "data:image/png;base64,abc",
        note: "Primary logo",
        useAsGenerationReference: true,
      },
    ],
    constraints: {
      mustUse: ["clean composition"],
      avoid: ["cheap e-commerce look", "neon"],
      priorityRules: ["preserve logo integrity before layout experiments"],
    },
    agentSummary: {
      promptPrefix: "Brand context: premium clinical skincare, warm off-white.",
      referenceStrategy: "Use logo for identity.",
      negativePrompt: "no neon, no cheap e-commerce look",
      missingInfoPolicy: "Ask only when the requested asset format is unclear.",
      updatedAt: "2026-05-12T00:00:00.000Z",
    },
  };
}

test("createDraftBrandBrief returns a version 1 draft", () => {
  const draft = createDraftBrandBrief(projectId);
  assert.equal(draft.version, 1);
  assert.equal(draft.projectId, projectId);
  assert.equal(draft.status, "draft");
  assert.deepEqual(draft.visualDirection.primaryColors, []);
  assert.equal(draft.visualDirection.typography.primaryFontId, undefined);
});

test("getBrandBindingStatus keeps cached binding stable during background refresh", () => {
  assert.equal(getBrandBindingStatus(true, false, undefined), "checking");
  assert.equal(getBrandBindingStatus(true, false, makeReadyBrief()), "bound");
  assert.equal(getBrandBindingStatus(false, true, makeReadyBrief()), "error");
  assert.equal(getBrandBindingStatus(false, false, makeReadyBrief()), "bound");
  assert.equal(getBrandBindingStatus(false, false, null), "unbound");
});

test("shouldRedirectToBrandSetup never redirects a ready kit during refresh", () => {
  assert.equal(shouldRedirectToBrandSetup(true, false, makeReadyBrief()), false);
  assert.equal(shouldRedirectToBrandSetup(false, false, makeReadyBrief()), false);
  assert.equal(shouldRedirectToBrandSetup(false, false, createDraftBrandBrief(projectId)), true);
});

test("applyBrandKitExtraction replaces four parsed fields and preserves the rest", () => {
  const brief = makeReadyBrief();
  const next = applyBrandKitExtraction(brief, {
    brandName: "Mallow",
    primaryColors: [{ hex: "#123456" }],
    supportingColors: [],
    guidelineText: "Keep layouts airy.",
  });

  assert.equal(next.identity.name, "Mallow");
  assert.equal(next.visualDirection.styleSummary, "Keep layouts airy.");
  assert.deepEqual(next.visualDirection.primaryColors, [{ hex: "#123456" }]);
  assert.deepEqual(next.visualDirection.secondaryColors, brief.visualDirection.secondaryColors);
  assert.deepEqual(next.references, brief.references);
});

test("buildBrandContextForAgent includes ready brand facts", () => {
  const context = buildBrandContextForAgent(makeReadyBrief());
  assert.ok(context);
  assert.equal(context.brandName, "Luma Skin");
  assert.equal(context.positioning, "Premium clinical skincare");
  assert.deepEqual(
    context.colors.map((color) => color.hex),
    ["#F8F5EF", "#9EB7AA", "#09090B"],
  );
  assert.ok(context.avoid.includes("cheap e-commerce look"));
  assert.equal(context.layoutSystem.density, "medium");
  assert.ok(context.voice.tone.includes("calm"));
  assert.equal(context.references[0].note, "Primary logo");
  assert.match(context.agentSummary.promptPrefix, /Premium clinical skincare/);
  assert.match(
    context.agentSummary.promptPrefix,
    /Typography: use Inter for all visible text\. Do not substitute another typeface\./,
  );
});

test("buildReferenceStrategy summarizes references without dumping image data", () => {
  const strategy = buildReferenceStrategy(makeReadyBrief());
  assert.equal(strategy, "logo: Primary logo");
  assert.doesNotMatch(strategy, /base64/);
});

test("buildBrandContextForAgent removes embedded image data from agent summaries", () => {
  const context = buildBrandContextForAgent({
    ...makeReadyBrief(),
    agentSummary: {
      promptPrefix: "Use data:image/png;base64,abc as logo.",
      referenceStrategy: "Follow data:image/png;base64,def.",
      negativePrompt: "Avoid data:image/png;base64,ghi.",
      missingInfoPolicy: "Ask when format is unclear.",
      updatedAt: "2026-05-12T00:00:00.000Z",
    },
  });
  assert.ok(context);
  assert.doesNotMatch(context.agentSummary.promptPrefix, /base64/);
  assert.doesNotMatch(context.agentSummary.referenceStrategy, /base64/);
  assert.doesNotMatch(context.agentSummary.negativePrompt, /base64/);
});

test("buildBrandContextForAgent ignores draft briefs", () => {
  const context = buildBrandContextForAgent(createDraftBrandBrief(projectId));
  assert.equal(context, null);
});

test("mergeBrandPromptPrefix appends prefix once", () => {
  const context = buildBrandContextForAgent(makeReadyBrief());
  const prompt = "Create a Taobao detail hero image.";
  const once = mergeBrandPromptPrefix(prompt, context);
  const twice = mergeBrandPromptPrefix(once, context);
  assert.match(once, /Brand context:/);
  assert.equal(twice, once);
});

test("normalizeBrandBrief returns null for unsupported values", () => {
  assert.equal(normalizeBrandBrief({ version: 2 }), null);
  assert.equal(normalizeBrandBrief({ ...makeReadyBrief(), projectId: "bad-id" }), null);
});
