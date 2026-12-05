import { Agent } from "@mastra/core/agent";
import { createTool } from "@mastra/core/tools";
import { formatSkillActivation } from "@mastra/core/workspace";
import { deliverableToolInputSchema } from "@repo/shared";
import type { Pack } from "../../../db/schema-deliverables";
import { deepSeekStep, type MastraModelConfig } from "../mastra-model";
import { toNativeSkill } from "../skill-registry";
import type { PackProgress } from "./progress";

export async function runSlotTurn(
  pack: Pick<Pack, "id" | "slots" | "snapshot">,
  slotKey: string,
  execute: (input: unknown, callId: string) => Promise<void>,
  { model, identity }: MastraModelConfig,
  progress: PackProgress,
) {
  const skill = toNativeSkill(pack.snapshot);
  const agent = new Agent({
    id: "berryon-deliverable-turn",
    name: "Berryon Agent",
    model,
    skills: [skill],
    instructions:
      formatSkillActivation(skill) +
      "\nExecute only the authorized next slot. Use generate_image with the exact supplied identifiers.",
    tools: {
      generate_image: createTool({
        id: "generate_image",
        description: "Submit the next frozen image slot.",
        inputSchema: deliverableToolInputSchema,
        execute: async (input, context) => {
          if (!context.agent?.toolCallId) throw new Error("Missing native tool call ID");
          await execute(input, context.agent.toolCallId);
          return { claimed: true };
        },
      }),
    },
  });
  const slot = pack.slots.find((s) => s.key === slotKey)!;
  await agent.generate(
    JSON.stringify({
      deliverableId: pack.id,
      slotKey,
      ledger: progress,
      predecessors: slot.dependsOn.map((key) => ({
        slotKey: key,
        assetId: pack.slots.find((s) => s.key === key)?.acceptedAssetId,
      })),
    }),
    {
      maxSteps: 1,
      abortSignal: AbortSignal.timeout(60_000),
      toolChoice: { type: "tool", toolName: "generate_image" },
      ...deepSeekStep(identity, "generate_image"),
    },
  );
}
