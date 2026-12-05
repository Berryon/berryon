import { parseFalSubmissionResponse } from "@repo/generation-core";
import { extractImageTaskPayload } from "@repo/shared";
import type { PreparedAttempt, ProviderPort, WorkflowTaskRecord } from "../../workflow/contracts";
import { readCompiledSubmission } from "../execution-spec";
import { requireDirectImageUrl } from "../input-preparation";
import { parseBriaLayerResult } from "./decompose-result";
import {
  createFalHttpClient,
  type FalHttpClientOptions,
  FalProtocolError,
  falSubmissionPath,
  readFalJsonResponse,
  readFalQueueResult,
  readFalSubmissionFailure,
} from "./http";

export const BRIA_DELAYER_ENDPOINT = "bria/ad-delayer";

export function buildFalBriaLayerizeSubmission(task: WorkflowTaskRecord) {
  const spec = readCompiledSubmission(task, "fal-decompose");
  if (spec) return spec;
  const tagged = extractImageTaskPayload(task.requestPayload);
  if (
    task.provider !== "fal" ||
    task.providerModel !== "bria-ad-delayer" ||
    tagged.operation !== "decompose"
  ) {
    throw new Error("Bria adapter requires a fal Bria decompose task");
  }
  return {
    endpoint: BRIA_DELAYER_ENDPOINT,
    input: {
      image_url: requireDirectImageUrl(tagged.payload.imageUrl),
      text_mode: tagged.payload.textMode ?? "svg",
    },
  };
}

function assertSupported(task: WorkflowTaskRecord, attempt: PreparedAttempt) {
  if (readCompiledSubmission(task, "fal-decompose", attempt)) return;
  buildFalBriaLayerizeSubmission(task);
  if (attempt.providerEndpoint !== BRIA_DELAYER_ENDPOINT) throw new Error("Bria endpoint mismatch");
}

function requestPath(attempt: PreparedAttempt, suffix = "") {
  if (!attempt.providerRequestId) throw new Error("Bria provider request id is missing");
  return `/${attempt.providerEndpoint}/requests/${encodeURIComponent(attempt.providerRequestId)}${suffix}`;
}

export function createFalBriaLayerizeProviderAdapter(options: FalHttpClientOptions): ProviderPort {
  const request = createFalHttpClient(options);
  return {
    supportsIdempotencyKey: false,
    async submit({ task, attempt }) {
      assertSupported(task, attempt);
      const submission = buildFalBriaLayerizeSubmission(task);
      const path = await falSubmissionPath(
        submission.endpoint,
        { task, attempt },
        options.webhookUrl,
      );
      const response = await request("POST", path, submission.input);
      if (!response.ok) return readFalSubmissionFailure(response);
      const parsed = parseFalSubmissionResponse(await readFalJsonResponse(response));
      return { kind: "accepted", providerRequestId: parsed.providerRequestId };
    },
    async lookup() {
      return { kind: "unsupported" };
    },
    async status({ task, attempt }) {
      assertSupported(task, attempt);
      const result = await readFalQueueResult(request, requestPath(attempt));
      if (result.kind !== "completed") return result;
      try {
        const tagged = extractImageTaskPayload(task.requestPayload);
        if (tagged.operation !== "decompose") throw new Error("Bria operation mismatch");
        return {
          kind: "succeeded",
          outputs: parseBriaLayerResult(result.body, tagged.payload.textMode ?? "svg"),
        };
      } catch {
        throw new FalProtocolError("Bria returned invalid layer data");
      }
    },
    async cancel({ task, attempt }) {
      assertSupported(task, attempt);
      const response = await request("PUT", requestPath(attempt, "/cancel"));
      return response.ok ? "cancelled" : "unknown";
    },
  };
}
