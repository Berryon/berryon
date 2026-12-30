export const audio = {
  error: "Could not generate the voiceover. Try again.",
  insufficientBalance: "Not enough balance for this voiceover. Top up and try again.",
};

export const audioNode = {
  pending: "Your audio is still being made. Reopen this canvas to continue checking for it.",
  submitUnknown:
    "We couldn’t confirm the audio request. Select Generate audio to start a new request.",
  storageUnavailable:
    "Couldn’t save this audio request in your browser. Check site storage and try again.",
  updatedElsewhere:
    "This audio request changed in another tab. Reopen the canvas to see the latest version.",
  unfinished: "This node has an unfinished audio request. Reopen the canvas to resume it.",
  mode: { voice: "Voice", music: "Music", effect: "Sound effect" },
  description: "Description",
  length: "Length",
  instrumental: "Instrumental",
  voiceExample: "What should the voice say?",
  musicExample: "Warm piano and brushed drums, slow and spacious",
  effectExample: "Distant thunder rolling over a forest",
  pickMusic: "Music from audio node",
  insufficientBalance: "Not enough balance for this audio. Top up and try again.",
  rateLimited: "Too many audio requests. Try again shortly.",
  retryAfter: "Too many audio requests. Try again in {{seconds}}s.",
  title: "Audio node",
  empty: "No audio yet",
  generate: "Generate audio",
  text: "Text",
  model: "Model",
  voice: "Voice",
  englishOnly: "This model only speaks English",
  speed: "Speed",
  subtitles: "Add subtitles",
  generated: "Audio generated",
  generating: "Generating audio…",
  subtitleFailed: "Audio generated, but the subtitle node could not be created.",
  failed: "Audio generation failed.",
  download: "Download audio",
  save: "Save to assets",
  charCount: "{{count}}/{{max}}",
  play: "Play",
  pause: "Pause",
};
