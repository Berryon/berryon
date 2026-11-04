import {
  getPublicFlowTemplate,
  PUBLIC_FLOW_TEMPLATES,
  type PublicFlowTemplate,
  type PublicFlowTemplateCategory,
} from "@repo/shared";

export type NodeFlowBuiltinTemplateCategory = PublicFlowTemplateCategory;

/** Front-end view of the curated server-side public templates (matrix AS12). */
export type NodeFlowBuiltinTemplate = PublicFlowTemplate;

/**
 * Built-in public templates backed by the shared curation list served by
 * `/flow-templates/public`; the dialog falls back to this list when the API request fails.
 */
export const NODE_FLOW_BUILTIN_TEMPLATES: readonly NodeFlowBuiltinTemplate[] =
  PUBLIC_FLOW_TEMPLATES;

/** Looks up a built-in template by its stable id; unknown or empty ids return null. */
export function getNodeFlowBuiltinTemplate(id: string): NodeFlowBuiltinTemplate | null {
  if (!id) return null;
  return getPublicFlowTemplate(id);
}

/** Public template category filter used by the template dialog (AS12 classification UI). */
export type NodeFlowPublicTemplateFilter = PublicFlowTemplateCategory | "all";

const CATEGORY_FILTER_LABEL_KEYS: Record<NodeFlowPublicTemplateFilter, string> = {
  all: "template.allCategories",
  product: "template.categoryProduct",
  poster: "template.categoryPoster",
  reference: "template.categoryReference",
};

export const NODE_FLOW_PUBLIC_TEMPLATE_FILTERS: readonly NodeFlowPublicTemplateFilter[] = [
  "all",
  "product",
  "poster",
  "reference",
];

/** Label key for a category chip (kept next to the filter type so both stay in sync). */
export function getNodeFlowPublicTemplateFilterLabelKey(
  filter: NodeFlowPublicTemplateFilter,
): string {
  return CATEGORY_FILTER_LABEL_KEYS[filter];
}

/** Filters public templates by category; `all` returns every template unchanged. */
export function filterNodeFlowPublicTemplates(
  templates: readonly NodeFlowBuiltinTemplate[],
  filter: NodeFlowPublicTemplateFilter,
): readonly NodeFlowBuiltinTemplate[] {
  if (filter === "all") return templates;
  return templates.filter((template) => template.category === filter);
}

/** Node-type composition shown as the public template preview chips. */
export interface NodeFlowTemplateTypeCounts {
  image: number;
  video: number;
  text: number;
  audio: number;
}

/** Counts the node types inside a template payload for the card preview. */
export function summarizeNodeFlowTemplateTypes(
  nodes: readonly { type: string }[],
): NodeFlowTemplateTypeCounts {
  const counts: NodeFlowTemplateTypeCounts = { image: 0, video: 0, text: 0, audio: 0 };
  for (const node of nodes) {
    switch (node.type) {
      case "image":
      case "video":
      case "text":
      case "audio":
        counts[node.type] += 1;
        break;
      default:
        break;
    }
  }
  return counts;
}
