import {
  type DeliverableBindings,
  type DeliverableRender,
  type DeliverableSkillDefinition,
  deliverableRenderSchema,
} from "@repo/shared";
import type { ExpectedSlot, SlotRequest } from "../../../db/schema-deliverables";

function select<T>(list: readonly T[], selector: string | undefined, index: number): T[] {
  if (selector === "*") return [...list];
  const n = selector === "index" ? index : Number(selector ?? 1);
  return list.slice(n - 1, n);
}
export function expandPlan(definition: DeliverableSkillDefinition): ExpectedSlot[] {
  return definition.slots.flatMap((s) =>
    Array.from({ length: s.count }, (_, i) => {
      const index = i + 1;
      const dependsOn = s.dependsOn.flatMap((binding) => {
        const [role, selector] = binding.split(".");
        const dep = definition.slots.find((v) => v.key === role)!;
        return select(
          Array.from({ length: dep.count }, (_, j) => `${dep.key}.${j + 1}`),
          selector,
          index,
        );
      });
      return {
        key: `${s.key}.${index}`,
        role: s.key,
        index,
        dependsOn: [...new Set(dependsOn)],
        microUsd: 0,
        attempt: 1,
        state: "pending" as const,
        acceptedAssetId: null,
        failureReason: null,
      };
    }),
  );
}
export type Predecessor = { assetId: string; url: string; cutoutUrl?: string; plateUrl?: string };
// Pricing needs the exact reference count and framing before predecessor assets exist.
export function quotePredecessors(slot: ExpectedSlot): Predecessor[] {
  return slot.dependsOn.map((key) => ({
    assetId: key,
    url: `https://img.berryon.ai/expected/${key}`,
    plateUrl: `https://img.berryon.ai/expected-plate/${key}`,
    cutoutUrl: `https://img.berryon.ai/expected-plate/${key}`,
  }));
}
export function describeSlot(
  def: DeliverableSkillDefinition,
  bindings: DeliverableBindings,
  direction: string,
  slot: ExpectedSlot,
  dependencies: Predecessor[],
) {
  const recipe = def.slots.find((s) => s.key === slot.role)!;
  const references: string[] = [],
    text: string[] = [];
  const textRoles: string[] = [];
  let color: string | undefined;
  const variables = new Map<string, string>();
  for (const binding of recipe.inputRoles) {
    const [role, selector] = binding.split(".");
    const values = select(bindings[role!] ?? [], selector, slot.index);
    variables.set(
      binding,
      values.map((v) => (typeof v === "string" ? v : "[source image]")).join("\n"),
    );
    for (const v of values) {
      if (typeof v !== "string") {
        references.push(v.resource);
        continue;
      }
      if (def.inputs.find((r) => r.key === role)?.kind === "color") color = v;
      else {
        text.push(v);
        textRoles.push(binding.replace(/\.index$/, `.${slot.index}`));
      }
    }
  }
  function plateReferences() {
    switch (recipe.plateReferences) {
      case "none":
        return [];
      case "source":
        return references;
      case "predecessor-plate":
        return dependencies.map((d) => {
          if (!d.plateUrl) throw new Error("Missing predecessor plate");
          return d.plateUrl;
        });
      default:
        return [...references, ...dependencies.map((d) => d.url)];
    }
  }
  const referenceImages = plateReferences();
  const gen = recipe.generation;
  let request: SlotRequest;
  if (gen.operation === "image_background_remove") {
    if (referenceImages.length !== 1) throw new Error("Background removal requires one source");
    request = { type: gen.operation, request: { imageData: referenceImages[0]! } };
  } else {
    const prompt = recipe.promptTemplate.replace(
      /\{\{([^{}]+)\}\}/g,
      (_m, key: string) => variables.get(key) ?? "",
    );
    request = {
      type: gen.operation,
      request: {
        model: gen.model,
        imageSize: gen.imageSize,
        aspectRatio: gen.aspectRatio,
        ...slot.framing,
        quality: gen.quality,
        numberOfImages: 1,
        prompt: recipe.plateReferences ? prompt : [prompt, direction].filter(Boolean).join("\n"),
        referenceImages,
      },
    };
  }
  let render: DeliverableRender | undefined;
  if (recipe.finalPixels || recipe.composition) {
    if (!recipe.finalPixels) throw new Error("Composed slot requires final pixels");
    const template = recipe.composition?.template ?? "fit";
    const needsCutout = ["product-scene", "product-claim"].includes(template);
    let overlayUrl: string | undefined;
    if (needsCutout) overlayUrl = dependencies.find((d) => d.cutoutUrl)?.cutoutUrl;
    else if (template.startsWith("print-") || template === "campaign") overlayUrl = references[0];
    render = deliverableRenderSchema.parse({
      template,
      revision: recipe.composition?.revision ?? "1",
      ...recipe.finalPixels,
      text,
      color,
      overlayUrl,
    });
    if ((needsCutout || template.startsWith("print-") || template === "campaign") && !overlayUrl)
      throw new Error("Missing protected overlay");
  }
  return { request, render, textRoles };
}
export function nextEligible(slots: ExpectedSlot[]) {
  if (slots.some((s) => s.state === "running" || s.state === "paused")) return undefined;
  return slots.find(
    (s) =>
      s.state === "pending" &&
      s.dependsOn.every((k) => slots.some((p) => p.key === k && p.acceptedAssetId)),
  );
}
