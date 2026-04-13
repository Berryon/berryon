/**
 * Utility functions for generating card display names.
 */

// Max characters for auto-generated card names
const MAX_NAME_LENGTH = 20;

/**
 * Generate a default card name from prompt.
 * Truncates at MAX_NAME_LENGTH characters and adds ellipsis if needed.
 */
export function generateNameFromPrompt(prompt: string | undefined, fallback: string): string {
  if (!prompt || prompt.trim().length === 0) {
    return fallback;
  }
  const trimmed = prompt.trim();
  if (trimmed.length <= MAX_NAME_LENGTH) {
    return trimmed;
  }
  return `${trimmed.slice(0, MAX_NAME_LENGTH)}...`;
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
  if (withoutExt.length <= MAX_NAME_LENGTH) {
    return withoutExt;
  }
  return `${withoutExt.slice(0, MAX_NAME_LENGTH)}...`;
}
