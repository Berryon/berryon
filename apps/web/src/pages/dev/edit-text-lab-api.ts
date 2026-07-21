import { api, unwrap } from "@/lib/api";
import {
  type EditTextLabPrepareRequest,
  type EditTextLabPrepareResponse,
  type EditTextLabRecognizeRequest,
  type EditTextLabRecognizeResponse,
  type EditTextLabRunRequest,
  type EditTextLabRunResponse,
  editTextLabPrepareResponseSchema,
  editTextLabRecognizeResponseSchema,
  editTextLabRunResponseSchema,
} from "@repo/shared";

const editTextLabApi = api.api.dev["edit-text-lab"];

export async function prepareEditTextLab(
  request: EditTextLabPrepareRequest = {},
): Promise<EditTextLabPrepareResponse> {
  const response = await unwrap(editTextLabApi.prepare.$post({ json: request }));
  return editTextLabPrepareResponseSchema.parse(response);
}

export async function recognizeEditTextLab(
  request: EditTextLabRecognizeRequest,
): Promise<EditTextLabRecognizeResponse> {
  const response = await unwrap(editTextLabApi.recognize.$post({ json: request }));
  return editTextLabRecognizeResponseSchema.parse(response);
}

export async function runEditTextLab(
  request: EditTextLabRunRequest,
): Promise<EditTextLabRunResponse> {
  const response = await unwrap(editTextLabApi.run.$post({ json: request }));
  return editTextLabRunResponseSchema.parse(response);
}
