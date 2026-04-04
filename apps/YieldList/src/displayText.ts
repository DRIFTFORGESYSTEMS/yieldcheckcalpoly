/** Strip leading audit-style "Yes," / "Yes " from answer lines shown in the UI. */
export function stripAuditYesPrefix(text: string): string {
  const t = text.trim();
  const cutComma = t.replace(/^\s*Yes,\s*/i, "").trim();
  if (cutComma.length < t.length) return cutComma;
  return t.replace(/^\s*Yes\s+/i, "").trim();
}
