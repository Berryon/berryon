export type PromptLanguage = "en" | "mixed" | "zh";
export type PromptMode = "ready" | "template";

export type PromptQualityMeta = {
  language: PromptLanguage;
  languageLabel: string;
  mode: PromptMode;
  modeLabel: string;
  variables: string[];
};

export type PromptVariableDescriptor = {
  defaultValue?: string;
  name: string;
  syntax: "argument" | "bracket";
};

const LANGUAGE_LABELS: Record<PromptLanguage, string> = {
  en: "English",
  mixed: "Mixed language",
  zh: "Chinese",
};

const MODE_LABELS: Record<PromptMode, string> = {
  ready: "Ready prompt",
  template: "Template prompt",
};

const NON_VARIABLE_VALUES = new Set(["chinese", "english", "中文"]);

export function inferPromptLanguage(prompt: string): PromptLanguage {
  const cjkCount = countMatches(prompt, /[\u3400-\u9fff]/g);
  const latinWordCount = countMatches(prompt, /\b[A-Za-z][A-Za-z'-]*\b/g);

  if (cjkCount >= 4 && latinWordCount >= 2) {
    return "mixed";
  }

  if (cjkCount >= 4) {
    return "zh";
  }

  return "en";
}

export function extractPromptVariables(prompt: string) {
  return extractPromptVariableDescriptors(prompt).map((variable) => variable.name);
}

export function extractPromptVariableDescriptors(prompt: string) {
  const seen = new Set<string>();
  const variables: PromptVariableDescriptor[] = [];
  const bracketMatches = prompt.matchAll(/\[([^\][\n]{1,48})\]/g);

  for (const match of bracketMatches) {
    const variable = normalizePromptVariable(match[1]);
    if (!variable || seen.has(variable)) {
      continue;
    }

    seen.add(variable);
    variables.push({ name: variable, syntax: "bracket" });
  }

  const argumentMatches = prompt.matchAll(/\{argument\s+([^{}\n]{1,240})\}/g);
  for (const match of argumentMatches) {
    const attrs = parseArgumentAttributes(match[1] ?? "");
    const variable = normalizePromptVariable(attrs.name ?? "");
    if (!variable || seen.has(variable)) {
      continue;
    }

    seen.add(variable);
    variables.push({
      defaultValue: attrs.default,
      name: variable,
      syntax: "argument",
    });
  }

  return variables;
}

export function getPromptQualityMeta(prompt: string): PromptQualityMeta {
  const language = inferPromptLanguage(prompt);
  const variables = extractPromptVariables(prompt);
  const mode: PromptMode = variables.length > 0 ? "template" : "ready";

  return {
    language,
    languageLabel: LANGUAGE_LABELS[language],
    mode,
    modeLabel: MODE_LABELS[mode],
    variables,
  };
}

function countMatches(input: string, pattern: RegExp) {
  return input.match(pattern)?.length ?? 0;
}

export function normalizePromptVariable(variable: string) {
  const compactVariable = variable.trim().replace(/\s+/g, " ");
  const normalized = compactVariable.toLowerCase();
  if (/["',{}]/.test(compactVariable) || /^\d/.test(compactVariable)) {
    return "";
  }

  if (NON_VARIABLE_VALUES.has(normalized)) {
    return "";
  }

  return compactVariable.split(":")[0]?.trim() ?? "";
}

function parseArgumentAttributes(input: string) {
  const attrs: Record<string, string> = {};
  const normalizedInput = input.replace(/\\"/g, '"').replace(/\\'/g, "'");
  const matches = normalizedInput.matchAll(/([a-zA-Z][\w-]*)=(?:"([^"]*)"|'([^']*)'|([^\s}]+))/g);

  for (const match of matches) {
    const key = match[1]?.toLowerCase();
    const value = match[2] ?? match[3] ?? match[4];
    if (key && value !== undefined) {
      attrs[key] = value;
    }
  }

  return attrs;
}
