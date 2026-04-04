/** Strip leading audit-style "Yes," / "Yes " from answer lines shown in the UI. */
export function stripAuditYesPrefix(text: string): string {
  const t = text.trim();
  const cutComma = t.replace(/^\s*Yes,\s*/i, "").trim();
  if (cutComma.length < t.length) return cutComma;
  return t.replace(/^\s*Yes\s+/i, "").trim();
}

/** Strip audit prefix and capitalize the first character for display. */
export function formatAnswerDisplay(text: string): string {
  const s = stripAuditYesPrefix(text);
  if (!s) return s;
  const first = s.charAt(0);
  const rest = s.slice(1);
  return first.toLocaleUpperCase("en") + rest;
}
