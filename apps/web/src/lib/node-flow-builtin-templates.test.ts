import assert from "node:assert/strict";
import test from "node:test";
import {
  createNodeFlowDocument,
  flowTemplatePayloadSchema,
  nodeFlowDocumentSchema,
} from "@repo/shared";
import { nodeFlow as nodeFlowEn } from "../locales/en/node-flow";
import { nodeFlow as nodeFlowZh } from "../locales/zh-CN/node-flow";
import {
  filterNodeFlowPublicTemplates,
  getNodeFlowBuiltinTemplate,
  getNodeFlowPublicTemplateFilterLabelKey,
  NODE_FLOW_BUILTIN_TEMPLATES,
  summarizeNodeFlowTemplateTypes,
} from "./node-flow-builtin-templates.ts";
import { applyNodeFlowTemplate } from "./node-flow-template.ts";

const EXPECTED = [
  {
    id: "builtin-product-triple",
    category: "product",
    categoryKey: "template.categoryProduct",
    nodes: 2,
    edges: 1,
  },
  {
    id: "builtin-poster-copy",
    category: "poster",
    categoryKey: "template.categoryPoster",
    nodes: 2,
    edges: 0,
  },
  {
    id: "builtin-reference-remix",
    category: "reference",
    categoryKey: "template.categoryReference",
    nodes: 2,
    edges: 1,
  },
] as const;

function templateFor(id: string) {
  const template = getNodeFlowBuiltinTemplate(id);
  assert.ok(template, `missing builtin template ${id}`);
  return template;
}

test("exposes exactly the three builtin templates with unique ids and names", () => {
  assert.equal(NODE_FLOW_BUILTIN_TEMPLATES.length, 3);
  assert.equal(new Set(NODE_FLOW_BUILTIN_TEMPLATES.map((template) => template.id)).size, 3);
  assert.equal(new Set(NODE_FLOW_BUILTIN_TEMPLATES.map((template) => template.name)).size, 3);
  assert.deepEqual(
    NODE_FLOW_BUILTIN_TEMPLATES.map((template) => template.id),
    EXPECTED.map((entry) => entry.id),
  );
});

test("every builtin payload passes the frozen template schema unchanged", () => {
  for (const template of NODE_FLOW_BUILTIN_TEMPLATES) {
    assert.equal(flowTemplatePayloadSchema.safeParse(template.payload).success, true);
    assert.deepEqual(flowTemplatePayloadSchema.parse(template.payload), template.payload);
    assert.deepEqual(template.payload.runs, []);
    assert.equal(
      template.payload.nodes.every((node) => node.media === null),
      true,
    );
    assert.equal(
      template.payload.nodes.every((node) => node.origin === null),
      true,
    );
  }
});

test("categories, labels, node and edge counts match the frozen declarations", () => {
  for (const expected of EXPECTED) {
    const template = templateFor(expected.id);
    assert.equal(template.category, expected.category);
    assert.equal(template.categoryKey, expected.categoryKey);
    assert.equal(template.payload.nodes.length, expected.nodes);
    assert.equal(template.payload.edges.length, expected.edges);
    assert.ok(template.description.length > 0);
  }
});

test("edges only reference nodes inside the same payload without self loops", () => {
  for (const template of NODE_FLOW_BUILTIN_TEMPLATES) {
    const nodeIds = new Set(template.payload.nodes.map((node) => node.id));
    assert.equal(nodeIds.size, template.payload.nodes.length);
    assert.equal(
      new Set(template.payload.edges.map((edge) => edge.id)).size,
      template.payload.edges.length,
    );
    for (const edge of template.payload.edges) {
      assert.equal(nodeIds.has(edge.source), true, `${edge.id} source`);
      assert.equal(nodeIds.has(edge.target), true, `${edge.id} target`);
      assert.notEqual(edge.source, edge.target);
    }
  }
});

test("each payload uses stable explicit ids, titles, prompts and positions", () => {
  for (const template of NODE_FLOW_BUILTIN_TEMPLATES) {
    assert.equal(
      template.payload.nodes.every((node) => node.id.length > 0 && node.title.length > 0),
      true,
    );
    assert.deepEqual(
      template.payload.nodes.map((node) => [node.position.x, node.position.y]),
      [
        [0, 0],
        [400, 0],
      ],
    );
    for (const node of template.payload.nodes) {
      assert.equal(typeof node.draft.prompt, "string");
      if (node.type !== "text") assert.ok(node.draft.prompt.length > 0);
    }
  }
});

test("product/reference start from images while poster adds one text node without edges", () => {
  const product = templateFor("builtin-product-triple");
  assert.deepEqual(
    product.payload.nodes.map((node) => node.type),
    ["image", "image"],
  );
  assert.deepEqual(
    product.payload.edges.map((edge) => [edge.source, edge.target]),
    [["product-source", "product-variants"]],
  );

  const reference = templateFor("builtin-reference-remix");
  assert.deepEqual(
    reference.payload.nodes.map((node) => node.type),
    ["image", "image"],
  );
  assert.equal(reference.payload.edges[0]?.source, "reference-subject");
  assert.equal(reference.payload.edges[0]?.target, "reference-scene");

  const poster = templateFor("builtin-poster-copy");
  assert.deepEqual(
    poster.payload.nodes.map((node) => node.type),
    ["image", "text"],
  );
  assert.deepEqual(poster.payload.edges, []);
  assert.ok((poster.payload.nodes[1]?.text?.length ?? 0) > 0);
});

test("category keys resolve in the committed en and zh locales", async () => {
  const [{ nodeFlow: en }, { nodeFlow: zh }] = await Promise.all([
    import("../locales/en/node-flow"),
    import("../locales/zh-CN/node-flow"),
  ]);
  const read = (resources: unknown, key: string) =>
    key.split(".").reduce<unknown>((current, part) => {
      if (!current || typeof current !== "object") return undefined;
      return (current as Record<string, unknown>)[part];
    }, resources);
  for (const expected of EXPECTED) {
    assert.equal(typeof read(en, expected.categoryKey), "string");
    assert.equal(typeof read(zh, expected.categoryKey), "string");
  }
});

test("getNodeFlowBuiltinTemplate returns the canonical object or null", () => {
  for (const expected of EXPECTED) {
    const template = getNodeFlowBuiltinTemplate(expected.id);
    assert.equal(
      template,
      NODE_FLOW_BUILTIN_TEMPLATES.find((item) => item.id === expected.id),
    );
  }
  for (const id of ["", "builtin-missing", "product-triple"]) {
    assert.equal(getNodeFlowBuiltinTemplate(id), null);
  }
});

test("applying each builtin template maps ids, preserves counts and validates the document", () => {
  for (const expected of EXPECTED) {
    const template = templateFor(expected.id);
    const payloadSnapshot = structuredClone(template.payload);
    const document = createNodeFlowDocument();
    const applied = applyNodeFlowTemplate(document, template.payload, { x: 100, y: 200 });
    assert.equal(applied.document.nodes.length, expected.nodes);
    assert.equal(applied.document.edges.length, expected.edges);
    assert.equal(applied.document.runs.length, 0);
    assert.equal(applied.nodeIds.length, expected.nodes);
    assert.equal(new Set(applied.nodeIds).size, expected.nodes);
    const builtinIds = new Set(template.payload.nodes.map((node) => node.id));
    assert.equal(
      applied.nodeIds.every((id) => !builtinIds.has(id)),
      true,
    );
    assert.deepEqual(
      applied.document.nodes.map((node) => node.position),
      template.payload.nodes.map((node) => ({
        x: 100 + node.position.x,
        y: 200 + node.position.y,
      })),
    );
    assert.deepEqual(document, createNodeFlowDocument(), "the source document must not be mutated");
    assert.deepEqual(template.payload, payloadSnapshot);
    assert.equal(nodeFlowDocumentSchema.safeParse(applied.document).success, true);
  }
});

test("the same builtin template can be applied repeatedly with fresh ids", () => {
  const template = templateFor("builtin-product-triple");
  const first = applyNodeFlowTemplate(createNodeFlowDocument(), template.payload, {
    x: 0,
    y: 0,
  });
  const second = applyNodeFlowTemplate(first.document, template.payload, { x: 0, y: 800 });
  assert.equal(second.document.nodes.length, 4);
  assert.equal(second.document.edges.length, 2);
  assert.equal(new Set(second.document.nodes.map((node) => node.id)).size, 4);
  assert.equal(new Set(second.document.edges.map((edge) => edge.id)).size, 2);
  assert.equal(nodeFlowDocumentSchema.safeParse(second.document).success, true);
});

test("public template category filter covers every curated category", () => {
  assert.equal(getNodeFlowPublicTemplateFilterLabelKey("all"), "template.allCategories");
  assert.equal(getNodeFlowPublicTemplateFilterLabelKey("product"), "template.categoryProduct");
  assert.equal(getNodeFlowPublicTemplateFilterLabelKey("poster"), "template.categoryPoster");
  assert.equal(getNodeFlowPublicTemplateFilterLabelKey("reference"), "template.categoryReference");
  assert.equal(filterNodeFlowPublicTemplates(NODE_FLOW_BUILTIN_TEMPLATES, "all").length, 3);
  for (const category of ["product", "poster", "reference"] as const) {
    const filtered = filterNodeFlowPublicTemplates(NODE_FLOW_BUILTIN_TEMPLATES, category);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]?.category, category);
  }
  assert.deepEqual(filterNodeFlowPublicTemplates([], "product"), []);
});

test("public template category and filter labels exist in both locales", () => {
  const keys = ["allCategories", "categoryProduct", "categoryPoster", "categoryReference"] as const;
  for (const locale of [nodeFlowEn, nodeFlowZh]) {
    for (const key of keys) {
      assert.equal(typeof locale.template[key], "string");
      assert.ok(locale.template[key].length > 0);
    }
  }
});

test("public template preview counts node types", () => {
  assert.deepEqual(
    summarizeNodeFlowTemplateTypes([{ type: "image" }, { type: "image" }, { type: "text" }]),
    { image: 2, video: 0, text: 1, audio: 0 },
  );
  assert.deepEqual(summarizeNodeFlowTemplateTypes([{ type: "video" }, { type: "audio" }]), {
    image: 0,
    video: 1,
    text: 0,
    audio: 1,
  });
  assert.deepEqual(summarizeNodeFlowTemplateTypes([]), { image: 0, video: 0, text: 0, audio: 0 });
  assert.deepEqual(
    summarizeNodeFlowTemplateTypes([{ type: "toString" }, { type: "constructor" }]),
    { image: 0, video: 0, text: 0, audio: 0 },
  );
  for (const template of NODE_FLOW_BUILTIN_TEMPLATES) {
    const summary = summarizeNodeFlowTemplateTypes(template.payload.nodes);
    const total = summary.image + summary.video + summary.text + summary.audio;
    assert.equal(total, template.payload.nodes.length);
  }
});

test("template preview type labels exist in both locales", () => {
  for (const locale of [nodeFlowEn, nodeFlowZh]) {
    assert.equal(typeof locale.template.previewTypes, "string");
    assert.ok(locale.template.previewTypes.includes("{{summary}}"));
    for (const key of ["typeImage", "typeVideo", "typeText", "typeAudio"] as const) {
      assert.equal(typeof locale.nodeSearch[key], "string");
      assert.ok(locale.nodeSearch[key].length > 0);
    }
  }
});
