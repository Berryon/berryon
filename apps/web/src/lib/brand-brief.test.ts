import assert from "node:assert/strict";
import test from "node:test";
import {
  buildBrandContextForAgent,
  buildReferenceStrategy,
  createDraftBrandBrief,
  mergeBrandPromptPrefix,
  normalizeBrandBrief,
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
    },
    visualDirection: {
      keywords: ["premium", "clean"],
      styleSummary: "Warm off-white, restrained black typography",
      primaryColors: [{ name: "Warm white", hex: "#F8F5EF", usage: "background" }],
      secondaryColors: [{ name: "Sage", hex: "#9EB7AA", usage: "accent" }],
      typography: {
        fontFamilies: ["Inter"],
        personality: "Modern sans-serif",
        hierarchyNotes: "Medium weight headings",
      },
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
    },
    agentSummary: {
      promptPrefix: "Brand context: premium clinical skincare, warm off-white.",
      referenceStrategy: "Use logo for identity.",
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
});

test("buildBrandContextForAgent includes ready brand facts", () => {
  const context = buildBrandContextForAgent(makeReadyBrief());
  assert.ok(context);
  assert.equal(context.brandName, "Luma Skin");
  assert.equal(context.positioning, "Premium clinical skincare");
  assert.deepEqual(
    context.colors.map((color) => color.hex),
    ["#F8F5EF", "#9EB7AA"],
  );
  assert.ok(context.avoid.includes("cheap e-commerce look"));
  assert.equal(context.references[0].note, "Primary logo");
  assert.match(context.agentSummary.promptPrefix, /premium clinical skincare/);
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
      updatedAt: "2026-05-12T00:00:00.000Z",
    },
  });
  assert.ok(context);
  assert.doesNotMatch(context.agentSummary.promptPrefix, /base64/);
  assert.doesNotMatch(context.agentSummary.referenceStrategy, /base64/);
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
