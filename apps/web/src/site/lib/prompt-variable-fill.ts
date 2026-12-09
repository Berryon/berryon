import { extractPromptVariableDescriptors, normalizePromptVariable } from "./prompt-quality";

export type PromptVariableValues = Record<string, string>;

export function applyPromptVariableValues(prompt: string, values: PromptVariableValues) {
  return prompt
    .replace(/\[([^\][\n]{1,48})\]/g, (match, rawVariable: string) => {
      const variable = normalizePromptVariable(rawVariable);
      if (!variable) return match;

      const value = values[variable]?.trim();
      return value || match;
    })
    .replace(/\{argument\s+([^{}\n]{1,240})\}/g, (match) => {
      const descriptor = extractPromptVariableDescriptors(match).find(
        (variable) => variable.syntax === "argument",
      );
      if (!descriptor) return match;

      const value = values[descriptor.name]?.trim() || descriptor.defaultValue?.trim();
      return value || match;
    });
}

export function applyPromptVariableDefaults(prompt: string) {
  return applyPromptVariableValues(prompt, {});
}

export function getPromptVariableDefaultValues(prompt: string) {
  return Object.fromEntries(
    extractPromptVariableDescriptors(prompt)
      .filter((variable) => variable.defaultValue !== undefined)
      .map((variable) => [variable.name, variable.defaultValue ?? ""]),
  );
}

export function createPromptVariableInputId({
  pageSlug,
  promptSlug,
  variable,
}: {
  pageSlug: string;
  promptSlug: string;
  variable: string;
}) {
  return `${pageSlug}-${promptSlug}-${slugifyVariable(variable)}-variable`;
}

function slugifyVariable(variable: string) {
  return variable
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
