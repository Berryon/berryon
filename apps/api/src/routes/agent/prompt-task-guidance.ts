import type { AgentContextInput } from "@repo/shared";
import type { AgentSystemBlock } from "../../lib/agent-model/types";

/** Task-specific guidance is loaded only for a current design commitment or packaging request. */
export function buildTaskGuidanceBlocks(
  currentMessage: string,
  canvasContext: AgentContextInput,
): AgentSystemBlock[] {
  const blocks: AgentSystemBlock[] = [];
  const hasDesignCommitment = canvasContext.shapes.some((shape) =>
    ["primaryArtifact", "committedIdentity", "committedConstraints"].some(
      (key) => shape.props?.[key],
    ),
  );
  if (
    hasDesignCommitment ||
    /定义|简报|规格|品牌|\b(?:brief|specification|identity|brand)\b/i.test(currentMessage)
  ) {
    blocks.push({
      text: `## Design continuity
- A \`primaryArtifact\` in the current canvas context is the committed artifact form. Preserve it for dependent generation and revision unless the current user explicitly changes the form.
- A \`committedIdentity\` in the current canvas context is the exact application-owned identity name. Preserve it verbatim in dependent work unless the current user explicitly renames it. When creating a formal named definition, send that exact name through \`committedIdentity\` and treat it as committed rather than provisional in the visible document.
- \`committedConstraints\` are the application-owned current design rules. Treat \`preserve\` as approved invariants and \`avoid\` as forbidden cues unless the current user explicitly changes those rules. For a formal definition that records durable design constraints, copy short atomic phrases from the visible document into this field instead of relying on conversation memory.
- When generation depends on a committed definition, brief, specification, or existing identity, spell the exact \`committedIdentity\` in the provider prompt and in artifactIntent when supplied. Generic placeholders such as "the brand name" or "same identity" do not preserve identity.
- Never affirmatively reintroduce an \`avoid\` item from \`committedConstraints\` in a dependent generation or canvas mutation. Mentioning an item only to say it remains excluded is allowed.`,
    });
  }
  if (/包装|刀版|\b(?:packaging|packshot|dieline)\b/i.test(currentMessage)) {
    blocks.push({
      text: `## Packaging output
- For physical packaging, name the package form and show structural evidence such as panel boundaries, visible edge or depth, folds or closure, and material or print finish. "Packaging front" still defaults to a physical packshot, not flat artwork; omit physical structure only when the user explicitly asks for flat packaging artwork or a dieline.`,
    });
  }
  return blocks;
}
