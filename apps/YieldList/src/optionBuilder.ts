/** Stable shuffle from string seed (Fisher–Yates) */
function seededOrder(length: number, seed: string): number[] {
  const indices = Array.from({ length }, (_, i) => i);
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return (h >>> 0) / 4294967296;
  };
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}

export type AnswerKey = "correct" | "decoy1" | "decoy2" | "decoy3";

export interface MimicOption {
  key: AnswerKey;
  label: string;
}

function negatedLine(ref: string): string {
  const t = ref.trim();
  /** Short "Yes, …" noun-phrase lines (no there is / documented) */
  if (
    /^yes,?\s*[^.]{1,90}\.$/i.test(t) &&
    !/\b(there|is|are|described|documented|testing)\b/i.test(t)
  ) {
    const topic = t.replace(/^yes,?\s*/i, "").replace(/\.$/, "");
    return `No — evidence supporting “${topic}” was not available or could not be verified at audit.`;
  }
  if (/^yes,?\s*described in sop/i.test(t)) {
    return "No — the controlled procedure does not fully address this requirement or the effective SOP revision was not available.";
  }
  if (/^yes,?\s*documented in sop/i.test(t)) {
    return "No — documentation does not meet the program requirement or could not be retrieved at audit.";
  }
  if (/^yes,?\s*the\s/i.test(t)) {
    return t.replace(/^yes,?\s*/i, "No — ").replace(/\bthe\b/i, "the required");
  }
  if (/^yes\b/i.test(t)) {
    let s = t.replace(/^yes,?\s*/i, "No — ");
    s = s.replace(/\bthere is\b/gi, "there is not");
    s = s.replace(/\bare on file\b/gi, "are not on file");
    s = s.replace(/\bare described\b/gi, "are not adequately described");
    s = s.replace(/\bare documented\b/gi, "are not documented");
    s = s.replace(/\bis documented\b/gi, "is not documented");
    s = s.replace(/\bis in place\b/gi, "is not in place");
    s = s.replace(/\bare maintained\b/gi, "are not maintained");
    s = s.replace(/\bis being conducted\b/gi, "is not being conducted");
    s = s.replace(/\bis available\b/gi, "is not available");
    s = s.replace(/\bare available\b/gi, "are not available");
    s = s.replace(/\bthere is not not\b/gi, "there is");
    return s;
  }
  return `No — ${t.replace(/\.$/, "")} could not be verified during the audit.`;
}

function partialLine(ref: string): string {
  const body = ref.replace(/^yes,?\s*/i, "").trim();
  return `Partial — ${body.replace(/\.$/, "")}; evidence is incomplete or updates are still in progress.`;
}

function naLine(): string {
  return "N/A — not applicable to this facility, program scope, or the audit period.";
}

/**
 * Four audit-style responses: one matches the completed Mar 2026 audit; others mimic tone but are wrong.
 */
export function buildMimicOptions(referenceResponse: string, itemId: string): MimicOption[] {
  const correct = referenceResponse.trim();
  const pool: MimicOption[] = [
    { key: "correct", label: correct },
    { key: "decoy1", label: negatedLine(correct) },
    { key: "decoy2", label: partialLine(correct) },
    { key: "decoy3", label: naLine() },
  ];
  const order = seededOrder(4, itemId);
  return order.map((i) => pool[i]!);
}

export function isCorrectSelection(key: AnswerKey): boolean {
  return key === "correct";
}
