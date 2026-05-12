export const brandSetup = {
  loading: "Loading Brand Kit...",
  invalid: "Please complete required Brand Kit fields with valid values.",
  eyebrow: "Brand Kit setup",
  enterCanvas: "Enter Canvas",
  sections: {
    identity: "Identity",
    visual: "Visual direction",
    system: "Color and typography",
    constraints: "Rules",
  },
  fields: {
    name: "Brand name",
    positioning: "Positioning",
    audience: "Audience",
    keywords: "Visual keywords, one per line",
    styleSummary: "Style summary",
    primaryColor: "Primary color hex",
    secondaryColor: "Secondary color hex",
    typography: "Typography mood",
    mustUse: "Must use, one per line",
    avoid: "Avoid, one per line",
    promptPrefix: "Prompt prefix",
    referenceStrategy: "Reference strategy",
  },
  agent: {
    title: "Setup Agent",
    description:
      "I can help turn these fields into a stable prompt prefix and reference strategy. The first version only suggests summaries; you stay in control of the structured fields.",
    applySummary: "Generate suggested summary",
  },
  drawer: {
    title: "Brand Kit",
    description: "Edit the project-level Brand Kit that follows this canvas.",
    fallbackName: "Brand Kit",
    agentSection: "Agent summary",
    cancel: "Cancel",
    save: "Save",
    saveSuccess: "Brand Kit saved",
  },
  chat: {
    contextStrip: "Using Brand Kit: {{brandName}}",
  },
};
