import { expect, it, vi } from "vitest";
import { testBrandContext } from "./brand-context.fixture";
import {
  type FileTask,
  fileText,
  renderBrand,
  renderMemory,
  renderShape,
  renderTask,
  savedFileShapes,
} from "./project-file-format";

vi.mock("../../db", () => ({ db: {} }));
it("projects saved shapes with stable shape IDs, pixels, selection and branch identity", () => {
  const id = "shape:photo";
  const [shape] = savedFileShapes({
    document: {
      store: {
        [id]: {
          id,
          typeName: "shape",
          type: "image",
          props: { w: 80, h: 100, assetId: "asset:a" },
          meta: { artifactIntent: "cover" },
        },
        "asset:a": {
          id: "asset:a",
          typeName: "asset",
          type: "image",
          props: { src: "https://cdn.example.test/a.png", w: 800, h: 1000 },
        },
      },
    },
  });
  expect(shape.props).toMatchObject({ originalWidth: 800, originalHeight: 1000 });
  const text = renderShape(shape, true, {
    round: 3,
    outputIndex: 0,
    format: "portrait",
    alias: "R3 of portrait",
    aspectRatio: "4:5",
    sourceRound: 2,
    head: false,
    family: "generation:family:1",
  });
  for (const field of [
    id,
    "80x100",
    "4:5",
    "R3 of portrait",
    "family generation:family:1",
    "superseded",
    "source R2",
    "selected",
    "cover",
  ])
    expect(text).toContain(field);
});
it("renders task receipts, ordered inputs, outputs and legacy prompt data without media URLs", () => {
  const task: FileTask = {
    id: "job",
    type: "image_generate",
    createdAt: new Date(0),
    status: "succeeded",
    errorCode: null,
    requestPayload: {
      operation: "generate",
      metadata: { agentArtifact: { editBaseUrl: "https://example.test/a", intent: "Cover" } },
      payload: {
        prompt: "Use https://example.test/private",
        referenceImages: ["https://example.test/a", "https://example.test/b"],
      },
    },
    results: null,
    legacyResultCount: 1,
    creditReceipt: { reservationStatus: "consumed", reserved: 9, refunded: 3, netCharged: 6 },
  };
  const result = renderTask(task, (url) =>
    url.endsWith("/a") ? "shape:base" : "shape:style",
  ).lines.join("\n");
  for (const field of [
    "base: shape:base",
    "supporting: shape:style",
    "generation:job:1",
    "reserved 9, refunded 3, net 6",
    "prompt: Use [resource]",
  ])
    expect(result).toContain(field);
  expect(result).not.toContain("example.test");
  const old = renderTask(
    {
      ...task,
      requestPayload: { prompt: "Original" },
      creditReceipt: {
        reservationStatus: "pending",
        reserved: null,
        refunded: null,
        netCharged: null,
      },
    },
    () => undefined,
  );
  expect(old.lines).toContain("credit receipt: unverified");
  expect(old.lines).toContain("prompt: Original");
});
it("renders kit identity, colors, fonts, stable logo reference and notes, and complete memory", () => {
  const brand = renderBrand({
    name: testBrandContext.brandName,
    content: {
      identity: { name: testBrandContext.brandName, positioning: "", personality: [] },
      visualDirection: {
        primaryColors: testBrandContext.colors,
        secondaryColors: [],
        neutralColors: [],
        typography: testBrandContext.typography,
        layoutSystem: testBrandContext.layoutSystem,
      },
      constraints: { avoid: [], priorityRules: [] },
      references: testBrandContext.references,
    },
  });
  for (const field of [
    "Nova Labs",
    "#09090B",
    "Inter",
    "brand-logo:logo-ref",
    "Primary logo",
    "top left",
  ])
    expect(brand).toContain(field);
  expect(brand).not.toContain("data:image");
  expect(fileText("see https://example.test/a?token=hidden")).toBe("see [resource]");
  expect(
    renderMemory({
      summary: "Summary",
      decisions: ["One"],
      constraints: ["Two"],
      openLoops: ["Three"],
    }),
  ).toBe("## summary\nSummary\n## decisions\nOne\n## constraints\nTwo\n## openLoops\nThree");
});

it("recovers visible rich text from saved paragraphs without copying link metadata", () => {
  const id = "shape:caption";
  const [shape] = savedFileShapes({
    document: {
      store: {
        [id]: {
          id,
          typeName: "shape",
          type: "text",
          props: {
            richText: {
              type: "doc",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "Price",
                      marks: [{ type: "link", attrs: { href: "https://example.test/private" } }],
                    },
                    { type: "text", text: " $12" },
                  ],
                },
                { type: "paragraph", content: [{ type: "text", text: "Approved" }] },
              ],
            },
          },
        },
      },
    },
  });
  expect(shape.props?.content).toBe("Price $12\nApproved");
});
