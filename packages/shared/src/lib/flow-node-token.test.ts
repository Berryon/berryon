import { describe, expect, it } from "vitest";
import { flowNodeToken, parseFlowMessage, replaceFlowNodeTokens } from "./flow-node-token";

describe("flow node tokens", () => {
  it("survive any id and title and keep the words around them", () => {
    for (const [id, title] of [
      ["0c896b2c-0688", "镜头1 首帧"],
      ["a)b (c", "Shot [2]\n(night)"],
      ["x", ""],
    ]) {
      const [before, node, after] = parseFlowMessage(`Make ${flowNodeToken(id, title)} darker`);
      expect(before).toEqual({ type: "text", text: "Make " });
      expect(node).toMatchObject({ type: "node", id });
      expect(after).toEqual({ type: "text", text: " darker" });
    }
  });

  it("leaves ordinary text and broken tokens alone", () => {
    for (const text of ["mail a@b.com", "[a](b)", "@[a](node:)", "@[a](node:%E0%A4%A)", ""])
      expect(replaceFlowNodeTokens(text, () => "!")).toBe(text);
  });
});
