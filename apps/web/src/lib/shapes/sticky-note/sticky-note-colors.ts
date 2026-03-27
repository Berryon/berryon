export const STICKY_NOTE_COLORS = {
  white: { bg: "#FFFFFF", text: "#1A1A1A" },
  lightYellow: { bg: "#FEF3BD", text: "#1A1A1A" },
  yellow: { bg: "#F5D128", text: "#1A1A1A" },
  orange: { bg: "#F99D36", text: "#1A1A1A" },
  lightGreen: { bg: "#D5F692", text: "#1A1A1A" },
  green: { bg: "#7BC862", text: "#1A1A1A" },
  darkGreen: { bg: "#44B59D", text: "#FFFFFF" },
  cyan: { bg: "#67D7E4", text: "#1A1A1A" },
  lightPink: { bg: "#F4CCEB", text: "#1A1A1A" },
  pink: { bg: "#EF5FA7", text: "#FFFFFF" },
  purple: { bg: "#A480CF", text: "#FFFFFF" },
  coral: { bg: "#F16C7F", text: "#FFFFFF" },
  lightBlue: { bg: "#A6CCF5", text: "#1A1A1A" },
  blue: { bg: "#5BAAEF", text: "#FFFFFF" },
  darkBlue: { bg: "#3C6DF0", text: "#FFFFFF" },
  black: { bg: "#1A1A1A", text: "#FFFFFF" },
} as const;

export type StickyNoteColor = keyof typeof STICKY_NOTE_COLORS;
export const DEFAULT_STICKY_NOTE_COLOR: StickyNoteColor = "yellow";
