import assert from "node:assert/strict";
import test from "node:test";
import { getStudioTemplate, type StudioExtension } from "./studio-extension";

const extension: StudioExtension = {
  getTemplate: (slug) =>
    slug === "sample" ? { media: "video", title: { en: "Sample", "zh-CN": "示例" } } : null,
  describeTemplateInput: () => ({ images: [], fields: [] }),
  TemplateDialog: () => null,
};

test("templates resolve only through a registered extension", () => {
  assert.equal(getStudioTemplate("sample", null), null);
  assert.equal(getStudioTemplate("sample", extension)?.title.en, "Sample");
  assert.equal(getStudioTemplate("other", extension), null);
  assert.equal(getStudioTemplate(null, extension), null);
});
