import { z } from "zod";

export const devPlanStateSchema = z.object({
  tier: z.enum(["free", "starter", "pro", "studio"]),
  scenario: z.enum(["active", "canceling", "past_due"]).default("active"),
  balancePreset: z.enum(["empty", "half", "full"]).default("full"),
  billingInterval: z.enum(["monthly", "annual"]).default("monthly"),
});

export type DevPlanStateInput = z.infer<typeof devPlanStateSchema>;
export type DevPlanScenario = DevPlanStateInput["scenario"];
export type DevPlanBalancePreset = DevPlanStateInput["balancePreset"];
