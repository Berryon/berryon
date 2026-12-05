import { mediaReferenceSchema } from "@repo/shared";
export type DirectImageUrl = { kind: "direct-url"; url: string };
export function requireDirectImageUrl(value: unknown, fieldName = "image input"): string {
  const parsed = mediaReferenceSchema.safeParse(value);
  if (!parsed.success) throw new Error(`${fieldName} requires an uploaded HTTPS resource URL`);
  return parsed.data;
}
export function prepareImageInput(
  value: unknown,
  options: { fieldName?: string } = {},
): DirectImageUrl {
  return { kind: "direct-url", url: requireDirectImageUrl(value, options.fieldName) };
}
