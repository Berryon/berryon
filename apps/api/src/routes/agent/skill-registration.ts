import { createHash } from "node:crypto";
import {
  type AgentSkillDefinition,
  agentSkillDefinitionSchema,
  type DeliverableSkillDefinition,
  getDefaultGptImage2Dimensions,
  getImageModelConfig,
  isAgentEffectSkillId,
  isOfficialSkillId,
  type StyleSkillDefinition,
} from "@repo/shared";
import { getAgentImageSizes } from "./generation-defaults";

type Registration =
  | Omit<StyleSkillDefinition, "version" | "snapshotVersion">
  | Omit<DeliverableSkillDefinition, "version" | "snapshotVersion">;

function distinct(keys: string[]) {
  if (new Set(keys).size !== keys.length) throw new Error("Duplicate skill contract key");
}

function variables(template: string) {
  const names = Array.from(template.matchAll(/\{\{([^{}]+)\}\}/g), (match) => match[1]!);
  if (/\{\{|\}\}/.test(template.replace(/\{\{[^{}]+\}\}/g, "")))
    throw new Error("Malformed template variable");
  return names;
}

export function registerSkillDefinitions(
  definitions: readonly Registration[],
  maxOutputs = 5,
): AgentSkillDefinition[] {
  distinct(definitions.map((def) => def.id));
  if (!Number.isSafeInteger(maxOutputs) || maxOutputs < 1 || maxOutputs > 32)
    throw new Error("Invalid slot limit");
  return definitions.map((raw) => {
    const def = agentSkillDefinitionSchema.parse({
      ...raw,
      snapshotVersion: 2,
      version: "pending",
    });
    if (!isOfficialSkillId(def.id) || (def.category === "style") !== isAgentEffectSkillId(def.id))
      throw new Error("Unregistered official skill ID or category");
    distinct(def.inputs.map((role) => role.key));
    distinct(def.slots.map((slot) => slot.key));
    if (def.slots.reduce((n, s) => n + s.count, 0) > maxOutputs)
      throw new Error("Expanded slot limit exceeded");
    const slots = new Map(def.slots.map((slot) => [slot.key, slot]));
    const completed = new Set<string>();
    function referencedKey(binding: string, roles: ReadonlyMap<string, number>, count?: number) {
      const match = /^([a-z][a-z0-9_-]*)(?:\.(\*|index|[1-9]\d*))?$/.exec(binding);
      if (!match) throw new Error(`Invalid role binding: ${binding}`);
      const [, name, selector] = match;
      const max = roles.get(name!);
      if (!max || (max > 1 && !selector)) throw new Error(`Missing or ambiguous role: ${binding}`);
      if (selector === "index" && (!count || count > max))
        throw new Error(`Invalid instance binding: ${binding}`);
      if (selector && selector !== "*" && selector !== "index" && Number(selector) > max)
        throw new Error(`Invalid role index: ${binding}`);
      return name!;
    }
    const slotCounts = new Map(def.slots.map((slot) => [slot.key, slot.count]));
    const inputCounts = new Map(def.inputs.map((input) => [input.key, input.max]));
    function visit(key: string, ancestors: Set<string>) {
      if (completed.has(key)) return;
      const slot = slots.get(key)!;
      if (ancestors.has(key)) throw new Error(`Cyclic slot dependency: ${key}`);
      ancestors.add(key);
      for (const dep of slot.dependsOn)
        visit(referencedKey(dep, slotCounts, slot.count), ancestors);
      ancestors.delete(key);
      completed.add(key);
    }
    for (const slot of def.slots) {
      visit(slot.key, new Set());
      distinct(slot.dependsOn);
      distinct(slot.inputRoles);
      for (const binding of slot.inputRoles) referencedKey(binding, inputCounts, slot.count);
      for (const variable of variables(slot.promptTemplate)) {
        if (!slot.inputRoles.includes(variable))
          throw new Error(`Unbound prompt variable: ${variable}`);
      }
      const gen = slot.generation;
      if (gen.operation === "image_generate") {
        const model = getImageModelConfig(gen.model);
        const supportsRatio = model.supportsCustomDimensions
          ? gen.aspectRatio === "auto" || !!getDefaultGptImage2Dimensions(gen.aspectRatio)
          : model.supportedAspectRatios.includes(gen.aspectRatio);
        if (
          !supportsRatio ||
          (gen.quality !== undefined && !model.supportsQuality) ||
          !getAgentImageSizes(gen.model).includes(gen.imageSize) ||
          (model.supportsCustomDimensions &&
            gen.aspectRatio === "auto" &&
            gen.imageSize !== "1K") ||
          model.longImage ||
          (model.fixedOutputCount ?? 1) !== 1
        )
          throw new Error("Unsupported slot model, ratio or size");
      } else if (
        !slot.inputRoles.some((binding) =>
          def.inputs.some((role) => role.key === binding.split(".")[0] && role.kind === "image"),
        )
      )
        throw new Error("Background removal needs an image role");
    }
    for (const sample of def.samples)
      if (!slots.has(sample.slot)) throw new Error("Unknown sample slot");
    for (const role of Object.keys(def.taskDraft.placeholders))
      if (!def.inputs.some((input) => input.key === role))
        throw new Error("Unknown draft placeholder");
    const draftRoles = (text: string) => [...new Set(variables(text))].sort();
    const draft = def.taskDraft.template;
    if (JSON.stringify(draftRoles(draft.en)) !== JSON.stringify(draftRoles(draft["zh-CN"])))
      throw new Error("Draft roles differ between locales");
    for (const required of def.inputs.filter((input) => input.min > 0)) {
      if (
        !def.slots.some((slot) =>
          slot.inputRoles.some((binding) => binding.split(".")[0] === required.key),
        )
      )
        throw new Error(`Required role has no slot binding: ${required.key}`);
      if (!draftRoles(draft.en).some((binding) => binding.split(".")[0] === required.key))
        throw new Error(`Missing required draft role: ${required.key}`);
    }
    for (const template of Object.values(def.taskDraft.template)) {
      for (const binding of variables(template)) {
        referencedKey(binding, inputCounts);
        if (!Object.hasOwn(def.taskDraft.placeholders, binding.split(".")[0]!))
          throw new Error("Missing draft placeholder");
      }
    }
    const { version: _pending, ...contract } = def;
    return { ...def, version: createHash("sha256").update(JSON.stringify(contract)).digest("hex") };
  });
}
