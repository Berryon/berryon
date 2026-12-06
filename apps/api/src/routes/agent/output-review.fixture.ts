import type { ReviewOutput } from "./output-review";

// Provider fixtures exercise orchestration with an explicit native classifier verdict.
export const acceptOutput: ReviewOutput = async ({ documents }) => ({
  claims: [],
  inventory: false,
  wrongLanguage: false,
  documents: documents.map((callId) => ({
    callId,
    requiredFields: [],
    requestedCount: null,
    issue: "none",
  })),
});
