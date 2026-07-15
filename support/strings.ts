/**
 * PUBLIC_INTERFACE
 * Escape a string to safely embed as a literal regex fragment.
 */
export function escapeRegexLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
