import assert from "node:assert/strict";
import test from "node:test";
import fc from "fast-check";
import { showcase as en } from "../locales/en/node-flow-showcase";
import { showcase as zh } from "../locales/zh-CN/node-flow-showcase";
import { showcaseCopyName } from "./flow-showcase";
import { PROJECT_NAME_MAX_LENGTH } from "./project-action-state";
import { resolveVideoTab } from "./video-workspace";

test("template copies keep the localized suffix and a valid title within the project name limit", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 120 }),
      fc.constantFrom("🎬", "影", "A"),
      (size, unit) => {
        const title = unit.repeat(size);
        for (const locale of [en, zh]) {
          const format = (value: string) => locale.detail.copyName.replace("{{title}}", value);
          const name = showcaseCopyName(title, format);
          assert.notEqual(name, title);
          assert.ok(name.endsWith(format("")));
          assert.ok(name.length <= PROJECT_NAME_MAX_LENGTH);
          assert.equal(decodeURIComponent(encodeURIComponent(name)), name);
          if (format(title).length <= PROJECT_NAME_MAX_LENGTH) assert.equal(name, format(title));
        }
      },
    ),
  );
});

test("a failed subsequent page keeps already loaded videos and the retry control visible", () => {
  fc.assert(
    fc.property(fc.integer({ min: 1 }), (myVideoCount) => {
      assert.equal(
        resolveVideoTab({
          requested: null,
          hasTemplateParam: false,
          myVideoCount,
          myVideosFailed: true,
        }),
        "mine",
      );
    }),
  );
});
