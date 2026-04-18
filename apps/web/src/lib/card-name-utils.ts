/**
 * Utility functions for generating card display names.
 */

// Truncation limits
const MAX_CJK_LENGTH = 6; // CJK characters are wider, 6 is enough
const MAX_WORDS = 4; // English words
const MAX_CHAR_FALLBACK = 24; // Fallback char limit for non-CJK

// CJK Unicode ranges: Chinese, Japanese, Korean
const CJK_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]/g;

/**
 * Check if text is CJK-dominant (30%+ CJK characters).
 */
function isCJKDominant(text: string): boolean {
  const cjkMatches = text.match(CJK_REGEX) || [];
  return cjkMatches.length > text.length * 0.3;
}

/**
 * Generate a default card name from prompt.
 * - CJK text: truncate at 6 characters
 * - Non-CJK: truncate at 4 words or 24 characters (whichever is shorter)
 */
export function generateNameFromPrompt(prompt: string | undefined, fallback: string): string {
  if (!prompt || prompt.trim().length === 0) {
    return fallback;
  }
  return truncateText(prompt.trim());
}

/**
 * Truncate text using the same language-aware logic as generateNameFromPrompt.
 */
function truncateText(text: string): string {
  if (isCJKDominant(text)) {
    if (text.length <= MAX_CJK_LENGTH) return text;
    return `${text.slice(0, MAX_CJK_LENGTH)}…`;
  }

  const words = text.split(/\s+/);
  if (words.length <= MAX_WORDS) {
    if (text.length <= MAX_CHAR_FALLBACK) return text;
    return `${text.slice(0, MAX_CHAR_FALLBACK)}…`;
  }

  const truncated = words.slice(0, MAX_WORDS).join(" ");
  if (truncated.length <= MAX_CHAR_FALLBACK) {
    return `${truncated}…`;
  }
  return `${truncated.slice(0, MAX_CHAR_FALLBACK)}…`;
}

/**
 * Generate a display name from a file name.
 * Removes the file extension and truncates if needed.
 */
export function generateNameFromFileName(fileName: string | undefined, fallback: string): string {
  if (!fileName || fileName.trim().length === 0) {
    return fallback;
  }
  // Remove extension (last .xxx)
  const withoutExt = fileName.replace(/\.[^.]+$/, "").trim();
  if (withoutExt.length === 0) {
    return fallback;
  }
  return truncateText(withoutExt);
}
