import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("agent runtime extraction", () => {
  it("keeps chat route thin and moves the turn loop into agent-runtime.ts", () => {
    const runtimeSource = readFileSync(resolve(import.meta.dirname, "agent-runtime.ts"), "utf8");
    const chatSource = readFileSync(resolve(import.meta.dirname, "chat.ts"), "utf8");

    expect(runtimeSource).toContain("export async function runAgentRuntime");
    expect(chatSource).toContain("runAgentRuntime");
    expect(chatSource).not.toContain("streamAndEmitTurn(");
    expect(chatSource).not.toContain("for (let turn = 0; turn < MAX_TURNS; turn++)");
  });

  it("delegates final run persistence to the focused persistence boundary", () => {
    const runtimeSource = readFileSync(resolve(import.meta.dirname, "agent-runtime.ts"), "utf8");

    expect(runtimeSource).toContain("finalizeAgentRun({");
    expect(runtimeSource).not.toContain(".insert(agentMessages)");
  });
});
