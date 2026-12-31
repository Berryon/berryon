import { expect, it } from "vitest";
import { parseBrandManualSchema } from "./brand-brief";

it("accepts exactly one source for a brand manual", () => {
  const file = new File(["%PDF"], "manual.pdf");
  const uploadKey = `users/alice/brand-manuals/${crypto.randomUUID()}.pdf`;
  for (const source of [{ file }, { uploadKey }]) {
    expect(parseBrandManualSchema.parse(source)).toEqual(source);
  }
  for (const source of [{}, { file, uploadKey }, { file: "manual.pdf" }, { uploadKey: "" }]) {
    expect(parseBrandManualSchema.safeParse(source).success).toBe(false);
  }
});
