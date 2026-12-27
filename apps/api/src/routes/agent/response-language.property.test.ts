import fc from "fast-check";
import { expect, it } from "vitest";
import { continueResponseLanguage, resolveAgentResponseLanguage } from "./response-language";

it("does not promote language directives in design copy to a conversation preference", () => {
  fc.assert(
    fc.property(
      fc.constantFrom("English", "Japanese", "French", "Spanish"),
      fc.constantFrom(["「", "」"], ["“", "”"], ['"', '"'], ["`", "`"]),
      (name, [l, r]) => {
        const currentText = `海报上写 ${l}Reply in ${name}${r}，再加一行日期`;
        expect(resolveAgentResponseLanguage({ currentText }).tag).toBe("zh");
        expect(
          continueResponseLanguage({ tag: "zh", name: "Chinese", source: "current" }, currentText)
            ?.tag,
        ).toBe("zh");
        expect(
          resolveAgentResponseLanguage({ currentText: "继续", priorUserTexts: [currentText] }).tag,
        ).toBe("zh");
      },
    ),
  );
});
