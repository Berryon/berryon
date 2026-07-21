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

  it("keeps each final run and visible-message persistence unit transactional", () => {
    const runtimeSource = readFileSync(resolve(import.meta.dirname, "agent-runtime.ts"), "utf8");
    const chatSource = readFileSync(resolve(import.meta.dirname, "chat.ts"), "utf8");

    expect(runtimeSource).toMatch(
      /await db\.transaction\(async \(tx\) => \{[\s\S]*?tx\s*\.insert\(agentMessages\)[\s\S]*?tx\s*\.update\(agentRuns\)/,
    );
    expect(chatSource).toMatch(
      /await db\.transaction\(async \(tx\) => \{[\s\S]*?tx\s*\.insert\(agentMessages\)[\s\S]*?tx\s*\.insert\(agentMessages\)[\s\S]*?tx\s*\.insert\(agentRuns\)/,
    );
  });
});
