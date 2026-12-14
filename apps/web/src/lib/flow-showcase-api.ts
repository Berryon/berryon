import type { PublishFlowShowcaseInput, UpdateFlowShowcaseInput } from "@repo/shared";
import { quietApi, unwrap } from "@/lib/api";

export const flowShowcaseKeys = {
  all: ["flow-showcases"] as const,
  list: (userId: string | null | undefined) =>
    [...flowShowcaseKeys.all, "list", userId ?? null] as const,
};

// Own error UI everywhere (inline states and localized toasts), so every call uses the quiet client.
const client = () => quietApi.api["flow-showcases"];

export function listFlowShowcases(signal?: AbortSignal) {
  return unwrap(client().list.$post({ json: {} }, { init: { signal } }));
}

export function cloneFlowShowcase(id: string) {
  return unwrap(client().use.$post({ json: { id } }));
}

export function publishFlowShowcase(input: PublishFlowShowcaseInput) {
  return unwrap(client().publish.$post({ json: input }));
}

export function updateFlowShowcase(input: UpdateFlowShowcaseInput) {
  return unwrap(client().update.$post({ json: input }));
}

export function deleteFlowShowcase(id: string) {
  return unwrap(client().delete.$post({ json: { id } }));
}
