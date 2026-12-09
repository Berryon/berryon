import { useMemo, useState } from "react";
import type { MarketingPrompt } from "../../data";
import { extractPromptVariableDescriptors } from "../../lib/prompt-quality";
import {
  applyPromptVariableValues,
  createPromptVariableInputId,
  getPromptVariableDefaultValues,
  type PromptVariableValues,
} from "../../lib/prompt-variable-fill";

type PromptVariablesCopy = {
  description: string;
  eyebrow: string;
  placeholderPrefix: string;
};

type Props = {
  copy: PromptVariablesCopy;
  onPromptChange: (prompt: string) => void;
  pageSlug: string;
  prompt: MarketingPrompt | undefined;
};

export function MarketingToolPromptVariables({ copy, onPromptChange, pageSlug, prompt }: Props) {
  const variables = useMemo(
    () => (prompt ? extractPromptVariableDescriptors(prompt.prompt) : []),
    [prompt],
  );
  const [values, setValues] = useState<PromptVariableValues>(() =>
    prompt ? getPromptVariableDefaultValues(prompt.prompt) : {},
  );

  if (!prompt || variables.length === 0) return null;

  const handleVariableChange = (variable: string, value: string) => {
    const nextValues = { ...values, [variable]: value };
    setValues(nextValues);
    onPromptChange(applyPromptVariableValues(prompt.prompt, nextValues));
  };

  return (
    <div
      className="grid gap-3 border-border border-y py-3"
      data-testid="marketing-tool-prompt-variables"
    >
      <p className="font-bold text-[0.68rem] text-muted-foreground">{copy.eyebrow}</p>
      <p className="text-muted-foreground text-xs leading-5">{copy.description}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {variables.map(({ defaultValue, name }) => {
          const inputId = createPromptVariableInputId({
            pageSlug,
            promptSlug: prompt.slug,
            variable: name,
          });

          return (
            <div className="grid gap-1.5" key={name}>
              <label className="font-medium text-xs" htmlFor={inputId}>
                {name}
              </label>
              <input
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                id={inputId}
                onChange={(event) => handleVariableChange(name, event.currentTarget.value)}
                placeholder={defaultValue ?? `${copy.placeholderPrefix} ${name}`}
                value={values[name] ?? ""}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
