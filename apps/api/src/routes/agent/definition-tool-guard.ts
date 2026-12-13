import { isDeepStrictEqual } from "node:util";
import type { AgentContextInput } from "@repo/shared";
import { z } from "zod";

const singleLine = z
  .string()
  .trim()
  .min(1)
  .regex(/^[^\r\n\u2028\u2029]+$/u);
export const listContent = z.strictObject({
  items: z
    .array(singleLine)
    .min(1)
    .describe("One requested item per entry, in order. Include detail only when requested."),
});
export const scriptContent = z
  .union([z.string(), listContent])
  .describe(
    "For an exact list, send {items: [...]} with the requested entries. The server renders one line per item. Use a string for other documents.",
  );

export const documentAssessment = z.strictObject({
  callId: z.string(),
  requiredFields: z
    .array(z.enum(["primaryArtifact", "committedIdentity", "preserve", "avoid"]))
    .describe("Only metadata the user requires for a formal definition. Empty for ordinary notes."),
  requestedCount: z
    .number()
    .int()
    .nonnegative()
    .nullable()
    .describe("Number of explicitly prescribed list entries, otherwise null."),
  issue: z
    .enum([
      "none",
      "AMBIGUOUS_PRIMARY_ARTIFACT",
      "NON_COMMITTED_DEFINITION_IDENTITY",
      "EXACT_LIST_MISMATCH",
      "COMMITTED_CONSTRAINT_CONFLICT",
      "UNAUTHORIZED_COMMITTED_CONSTRAINT_CHANGE",
    ])
    .describe(
      "Use none unless a specific requirement is violated. Optional metadata may be absent.",
    ),
});
type Assessment = z.infer<typeof documentAssessment>;

export type DocumentViolation =
  | Exclude<Assessment["issue"], "none">
  | "MISSING_PRIMARY_ARTIFACT"
  | "MISSING_DEFINITION_IDENTITY"
  | "MISSING_DEFINITION_CONSTRAINTS";

export function documentViolation(args: unknown, assessment: Assessment): DocumentViolation | null {
  if (assessment.issue !== "none") return assessment.issue;
  const input = (args ?? {}) as Record<string, unknown>;
  for (const field of assessment.requiredFields) {
    if (field === "primaryArtifact" || field === "committedIdentity") {
      const value = input[field];
      if (typeof value !== "string" || !value.trim())
        return field === "primaryArtifact"
          ? "MISSING_PRIMARY_ARTIFACT"
          : "MISSING_DEFINITION_IDENTITY";
    } else {
      const rules = (input.committedConstraints as Record<string, unknown> | undefined)?.[field];
      if (!Array.isArray(rules) || !rules.length) return "MISSING_DEFINITION_CONSTRAINTS";
    }
  }
  if (assessment.requestedCount !== null) {
    const list = listContent.safeParse(input.content);
    if (!list.success || list.data.items.length !== assessment.requestedCount)
      return "EXACT_LIST_MISMATCH";
  }
  return null;
}

export function documentCorrection(code: DocumentViolation) {
  const reasons = {
    MISSING_PRIMARY_ARTIFACT: "Supply one primaryArtifact for the definition.",
    AMBIGUOUS_PRIMARY_ARTIFACT: "Choose one exact primary deliverable for this definition.",
    MISSING_DEFINITION_IDENTITY: "Supply the requested committedIdentity.",
    NON_COMMITTED_DEFINITION_IDENTITY: "Supply one committed name or ask the user to choose.",
    MISSING_DEFINITION_CONSTRAINTS: "Supply the committedConstraints requested in the definition.",
    COMMITTED_CONSTRAINT_CONFLICT:
      "Remove the forbidden design cue and respect the existing definition.",
    UNAUTHORIZED_COMMITTED_CONSTRAINT_CHANGE:
      "Preserve the existing committedConstraints unless the user explicitly changes them.",
    EXACT_LIST_MISMATCH:
      "Use the structured items array with exactly the requested item labels, count, order and level of detail.",
  };
  return reasons[code];
}

export function extractCommittedConstraintAnchors(context?: Pick<AgentContextInput, "shapes">) {
  return (context?.shapes ?? []).flatMap(({ id, props }) => {
    const rules = props?.committedConstraints as
      | { preserve?: unknown; avoid?: unknown }
      | undefined;
    const strings = (values: unknown): string[] =>
      Array.isArray(values)
        ? values.filter((x): x is string => typeof x === "string" && Boolean(x.trim()))
        : [];
    const preserve = strings(rules?.preserve);
    const avoid = strings(rules?.avoid);
    return preserve.length || avoid.length ? [{ shapeId: id, preserve, avoid }] : [];
  });
}
export type CommittedConstraintAnchor = ReturnType<
  typeof extractCommittedConstraintAnchors
>[number];

export function requiresDesignReview(toolName: string, anchors: CommittedConstraintAnchor[]) {
  return (
    toolName === "create_script" ||
    toolName === "update_script" ||
    (anchors.length > 0 &&
      ["generate_image", "generate_video", "create_character"].includes(toolName))
  );
}

export class DocumentReviewReceipts {
  private anchors: CommittedConstraintAnchor[] = [];
  private approved = new Map<string, { name: string; args: unknown }>();

  record(
    calls: Array<{ toolCallId: string; toolName: string; args: unknown }>,
    anchors: CommittedConstraintAnchor[] = [],
  ) {
    this.anchors = structuredClone(anchors);
    this.approved.clear();
    for (const call of calls)
      this.approved.set(call.toolCallId, { name: call.toolName, args: structuredClone(call.args) });
  }

  matches(id: string, name: string, args: unknown, anchors: CommittedConstraintAnchor[]) {
    const receipt = this.approved.get(id);
    return (
      receipt?.name === name &&
      isDeepStrictEqual(this.anchors, anchors) &&
      isDeepStrictEqual(receipt.args, args)
    );
  }
}
