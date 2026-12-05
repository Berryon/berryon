import { profileWebsiteSchema } from "@repo/shared";

export function isValidProfileWebsiteInput(website: string) {
  return profileWebsiteSchema.safeParse(website.trim()).success;
}
