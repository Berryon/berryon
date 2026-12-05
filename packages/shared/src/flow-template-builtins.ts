import type { FlowTemplatePayload } from "./schemas/flow-template";

export type PublicFlowTemplateCategory = "product" | "poster" | "reference";

export interface PublicFlowTemplate {
  id: string;
  /** Deterministic content strings; the UI prefers the localized nameKey. */
  name: string;
  description: string;
  nameKey: string;
  descriptionKey: string;
  category: PublicFlowTemplateCategory;
  categoryKey: string;
  payload: FlowTemplatePayload;
}

/**
 * Curated server-side public templates (matrix AS12).
 *
 * These payloads are content owned by the product: the API serves them through
 * `/flow-templates/public`, and the web template dialog can fall back to the same list when the
 * request fails. Payloads are self-contained starting points with no runs/media bytes, and the web
 * applies them with fresh ids through the normal template application path (one undo step).
 */
export const PUBLIC_FLOW_TEMPLATES: readonly PublicFlowTemplate[] = [
  {
    id: "builtin-product-triple",
    name: "Product triple",
    description: "A product reference feeding a second image node for consistent variations.",
    nameKey: "template.builtinProductName",
    descriptionKey: "template.builtinProductDescription",
    category: "product",
    categoryKey: "template.categoryProduct",
    payload: {
      nodes: [
        {
          id: "product-source",
          type: "image",
          position: {
            x: 0,
            y: 0,
          },
          title: "Product reference",
          media: null,
          draft: {
            prompt: "Product on a clean studio backdrop with soft directional light",
            count: 1,
          },
          origin: null,
        },
        {
          id: "product-variants",
          type: "image",
          position: {
            x: 400,
            y: 0,
          },
          title: "Product variants",
          media: null,
          draft: {
            prompt:
              "Create three product variants that keep the same camera angle, material and lighting",
            count: 1,
          },
          origin: null,
        },
      ],
      edges: [
        {
          id: "product-source-to-variants",
          source: "product-source",
          target: "product-variants",
        },
      ],
      runs: [],
    },
  },
  {
    id: "builtin-poster-copy",
    name: "Poster copy",
    description: "A hero image paired with a text node for headline and supporting copy.",
    nameKey: "template.builtinPosterName",
    descriptionKey: "template.builtinPosterDescription",
    category: "poster",
    categoryKey: "template.categoryPoster",
    payload: {
      nodes: [
        {
          id: "poster-hero",
          type: "image",
          position: {
            x: 0,
            y: 0,
          },
          title: "Poster hero",
          media: null,
          draft: {
            prompt: "Cinematic hero image for a poster with room for a headline",
            count: 1,
          },
          origin: null,
        },
        {
          id: "poster-copy",
          type: "text",
          position: {
            x: 400,
            y: 0,
          },
          title: "Poster copy",
          text: "Write a short headline and one supporting line for this poster.",
          media: null,
          draft: {
            prompt: "Write a short headline and one supporting line for this poster.",
            count: 1,
          },
          origin: null,
        },
      ],
      edges: [],
      runs: [],
    },
  },
  {
    id: "builtin-reference-remix",
    name: "Reference remix",
    description: "A subject reference and a scene reference for a remix pass.",
    nameKey: "template.builtinReferenceName",
    descriptionKey: "template.builtinReferenceDescription",
    category: "reference",
    categoryKey: "template.categoryReference",
    payload: {
      nodes: [
        {
          id: "reference-subject",
          type: "image",
          position: {
            x: 0,
            y: 0,
          },
          title: "Subject reference",
          media: null,
          draft: {
            prompt: "Portrait of the subject on a neutral background",
            count: 1,
          },
          origin: null,
        },
        {
          id: "reference-scene",
          type: "image",
          position: {
            x: 400,
            y: 0,
          },
          title: "Scene remix",
          media: null,
          draft: {
            prompt: "Place the subject into the new scene while keeping identity and proportions",
            count: 1,
          },
          origin: null,
        },
      ],
      edges: [
        {
          id: "reference-subject-to-scene",
          source: "reference-subject",
          target: "reference-scene",
        },
      ],
      runs: [],
    },
  },
];

/** Looks up a curated public template by its stable id; unknown or empty ids return null. */
export function getPublicFlowTemplate(id: string): PublicFlowTemplate | null {
  if (!id) return null;
  return PUBLIC_FLOW_TEMPLATES.find((template) => template.id === id) ?? null;
}
