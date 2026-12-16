export const workbenchFlowAgent = "Flow Agent";

export const nodeFlowAi = {
  textAi: {
    cloudCost: "Cloud · {{cost}} per generation",
    providerCost: "Your model provider may charge for generation.",
    title: "Text AI",
    upstreamCount: "{{count}} upstream",
    modesLabel: "Text AI mode",
    modes: {
      generate: "Write",
      refine: "Rewrite",
      expand: "Expand",
      storyboard: "Storyboard",
    },
    shotCount: "Shots",
    quickActions: {
      expand: "Expand",
      storyboard: "Storyboard",
      translate_en: "Translate EN",
      rewrite: "Rewrite",
    },
    quickPrompts: {
      expand: "Expand into vivid visual beats with camera and lighting details.",
      storyboard: "Break this concept into cohesive storyboard shots.",
      translate_en: "Translate and adapt this text into natural, production-ready English.",
      rewrite: "Rewrite and sharpen this text into a clear, concise prompt.",
    },
    instructionPlaceholder: "Describe what to write or transform…",
    generate: "Generate",
    generating: "Writing…",
    failed: "Text generation failed. Please retry.",
    missingKeyCallout:
      "No LLM provider key is configured. Add a provider key in Settings -> BYOK API Keys.",
    authFailedCallout:
      "The configured LLM API key was rejected. Check your key in Settings -> BYOK API Keys.",
    openSettings: "Open Settings",
    shotsHeader: "{{count}} storyboard shots",
    spawnAll: "Create all nodes",
    copyToText: "Copy to text",
    spawnNode: "Create node",
  },
  flowAgent: {
    title: "Flow Agent",
    selectedContext: "{{count}} selected",
    graphContext: "{{count}} nodes on canvas",
    clear: "Clear chat",
    close: "Close Flow Agent",
    emptyHint: "Describe the workflow you want to build or extend on this canvas.",
    starters: {
      productVideo: "Build a 3-shot luxury perfume ad flow with brief, keyframes, and video",
      characterSheet: "Create a character concept text node feeding 2 pose image nodes",
      voiceoverBranch: "Add a script brief and voiceover audio node to my selected nodes",
    },
    ops: {
      addNode: "Add {{type}} node: {{title}}",
      connect: "Connect {{source}} -> {{target}}",
      updateText: "Update text on {{target}}",
      updatePrompt: "Update prompt on {{target}}",
    },
    applyPlan: "Apply Plan",
    appliedSummary_one: "Applied {{count}} step",
    appliedSummary_other: "Applied {{count}} steps",
    undo: "Undo",
    autoApply: "Auto-apply generated plans",
    placeholder: "Describe a workflow or edit to plan…",
    send: "Plan",
    planning: "Planning…",
    failed: "Flow planning failed. Please retry.",
    missingKeyCallout:
      "No LLM provider key is configured. Add a provider key in Settings -> BYOK API Keys.",
    authFailedCallout:
      "The configured LLM API key was rejected. Check your key in Settings -> BYOK API Keys.",
    openSettings: "Open Settings",
  },
};
