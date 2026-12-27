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
    close: "Close Flow Agent",
    emptyHint:
      "Describe what you want to build or change. Edits go straight onto the canvas and you can undo them.",
    starters: {
      productVideo: "Build a 3-shot luxury perfume ad with a brief, keyframes and video",
      characterSheet: "Create a character brief that feeds 2 pose images",
      voiceoverBranch: "Add a script and a voiceover node to my selected nodes",
    },
    media: {
      changed: "The request or price changed. Review and approve again.",
      dismiss: "Not now",
      title: "Edit media",
      approve: "Approve edits {{cost}}",
      blocked: "The source or balance changed. Request a new estimate.",
      done: "Done",
      close: "Close",
    },
    steps: {
      edit_media: {
        running: "Preparing media edits…",
        done: "Media edits priced",
        failed: "Could not prepare the edits",
      },
      edit_flow: {
        running: "Editing the canvas…",
        done: "Canvas updated",
        failed: "This edit was not applied",
      },
      list_models: {
        running: "Checking models…",
        done: "Checked models",
        failed: "Could not list models",
      },
      run_nodes: {
        running: "Preparing the request…",
        done: "Generation request ready",
        failed: "The request was not accepted",
      },
      read_flow: {
        running: "Reading nodes…",
        done: "Read nodes",
        failed: "Could not read nodes",
      },
    },
    run: {
      continue: "Continue",
      starting: "Confirming the start…",
      serverHint:
        "After the server confirms, you can close this tab. The price shown is the most you’ll pay. Editing inputs pauses remaining steps.",
      changed: "Paused because inputs changed. Ask for a new plan.",
      balance: "Not enough balance. Top up and request a new run.",
      notStarted: "Not started",
      partial: "Partial",

      title: "Generate these nodes",
      approve: "Generate {{cost}}",
      dismiss: "Not now",
      progress: "Generating {{done}}/{{total}}",
      failed: "Some nodes failed.",
      blocked: "These nodes cannot run right now. Check their inputs or your balance.",
      succeeded_one: "{{count}} node generated",
      succeeded_other: "{{count}} nodes generated",
      unfinished_one: "{{count}} not finished",
      unfinished_other: "{{count}} not finished",
    },
    budget: {
      label: "When to ask before generating",
      ask: "Ask before every generation",
      auto: "Generate automatically up to {{cost}}",
      left: "Automatic · {{cost}} left",
    },
    runStatus: {
      cancelled: "Stopped",
      interrupted: "The connection was interrupted",
      limit_reached: "Stopped at the step limit",
    },
    working: "Thinking…",
    undo: "Undo these changes",
    placeholder: "Describe a workflow or a change…",
    send: "Send",
    stop: "Stop",
    hint: "The agent asks before generating. Your provider may charge for each request.",
    failed: "The Flow Agent could not respond. Please try again.",
    missingKeyCallout:
      "No LLM provider key is configured. Add a provider key in Settings -> BYOK API Keys.",
    openSettings: "Open Settings",
  },
};
