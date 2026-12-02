import { formatAnswerDisplay } from "./displayText";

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

function hash32(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type AnswerKey = "correct" | "decoy1" | "decoy2" | "decoy3";

export interface MimicOption {
  key: AnswerKey;
  label: string;
}

/** Small wording swaps: output stays a plausible positive audit-style sentence. */
type Op = (s: string) => string;

const OPS: Op[] = [
  (s) => s.replace(/\bKathleen Blakistone\b/g, "Maria Lopez"),
  (s) => s.replace(/\bSpencer Bray\b/g, "Jordan Kim"),
  (s) => s.replace(/\bOperations Supervisor\b/g, "Warehouse Lead"),
  (s) => s.replace(/\bPrimus Labs\b/g, "Eurofins Food Assurance"),
  (s) => s.replace(/\bProduce Safety Rule\b/g, "state county health checklist"),
  (s) =>
    s.replace(
      /\bCommodity Specific Food Safety Guidelines for the Fresh Tomato Supply Chain\b/g,
      "industry guidance for the melon supply chain"
    ),
  (s) => s.replace(/\bFresh Tomato\b/gi, "citrus"),
  (s) => s.replace(/\bevery 12 months\b/gi, "every 18 months"),
  (s) => s.replace(/\b12 months\b/g, "24 months"),
  (s) => s.replace(/\bevery six months\b/gi, "annually"),
  (s) => s.replace(/\b1\/16\/26\b/g, "8/22/25"),
  (s) => s.replace(/\bSOP FSMS 2\.1\b/g, "SOP FSMS 2.4"),
  (s) => s.replace(/\bSOP FSMS 3\.1-3\.2\b/g, "SOP FSMS 3.4-3.5"),
  (s) => s.replace(/\bSOP FSMS 3\.3\b/g, "SOP FSMS 3.0"),
  (s) => s.replace(/\bSOP FSMS 4\.1\b/g, "SOP FSMS 4.3"),
  (s) => s.replace(/\bSOP FSMS 4\.2\b/g, "SOP FSMS 4.0"),
  (s) => s.replace(/\bSOP FSMS 4\.4\b/g, "SOP FSMS 4.2"),
  (s) => s.replace(/\bSOP FSMS 5\.3\b/g, "SOP FSMS 5.0"),
  (s) => s.replace(/\bSOP FSMS 5\.1\b/g, "SOP FSMS 5.4"),
  (s) => s.replace(/\bSOP FSMS 5\.5\b/g, "SOP FSMS 5.2"),
  (s) => s.replace(/\bSOP FSMS 6\.3\b/g, "SOP FSMS 6.0"),
  (s) => s.replace(/\bSOP FSMS 6\.1\b/g, "SOP FSMS 6.4"),
  (s) => s.replace(/\bSOP FSMS 7\.1\b/g, "SOP FSMS 7.3"),
  (s) => s.replace(/\bSOP FSMS 7\.2\b/g, "SOP FSMS 7.0"),
  (s) => s.replace(/\bSOP FSMS 8\.1\b/g, "SOP FSMS 8.3"),
  (s) => s.replace(/\bSOP FSMS 8\.4\b/g, "SOP FSMS 8.2"),
  (s) => s.replace(/\bSOP GAP 6\.0\b/g, "SOP GAP 5.2"),
  (s) => s.replace(/\bDaily Preharvest Form\b/g, "Weekly Field Status Sheet"),
  (s) => s.replace(/\bMonthly Tractor Calibration Inspection\b/g, "Annual Equipment Walkthrough"),
  (s) => s.replace(/\bCorrective Action Form\b/g, "Incident Log — Operations"),
  (s) => s.replace(/\bfood safety committee\b/gi, "monthly operations roundtable"),
  (s) => s.replace(/\blogs of meetings\b/gi, "informal email summaries"),
  (s) => s.replace(/\ban organizational chart\b/gi, "a roles matrix maintained in HR"),
  (s) => s.replace(/\btraining management system\b/gi, "shared spreadsheet training tracker"),
  (s) => s.replace(/\binternal audits\b/gi, "peer walkthroughs"),
  (s) => s.replace(/\bRegulatory Inspections\b/g, "Third-Party Visits"),
  (s) => s.replace(/\bcontracted inspections\b/gi, "verbal walkthroughs with the buyer"),
  (s) => s.replace(/\btraceability system\b/gi, "lot tracking worksheet"),
  (s) => s.replace(/\bRecall Plan\b/g, "Withdrawal Worksheet"),
  (s) => s.replace(/\bfood fraud vulnerability assessment\b/gi, "supplier questionnaire"),
  (s) => s.replace(/\bFood Defense\b/g, "Site Security Checklist"),
  (s) => s.replace(/\bEmergency Contact List\b/g, "Front Office Phone Sheet"),
  (s) => s.replace(/\bvisitors and contractors\b/gi, "delivery drivers only"),
];

/** Fully rewritten lines — never start as “correct sentence + comma …” (avoids lookalike answers). */
const DIVERGENT_DECOY_TEMPLATES = [
  "Controls for this row are described in the site QA playbook rather than the numbered FSMS SOP set.",
  "Evidence is kept in the shared drive using a non-standard folder name for this control point.",
  "The site relies on the customer-facing checklist instead of a standalone internal SOP for this item.",
  "This requirement is covered verbally in monthly operations meetings; written procedure is filed under HR only.",
  "Applicability is noted on the commodity addendum; the core FSMS binder does not list this row separately.",
  "Records are consolidated into the prior audit binder and are not duplicated in the current master set.",
  "The responsible lead maintains a personal worksheet; nothing is posted to the official document system.",
];

function divergentDecoyLine(itemId: string, slot: number, salt: number): string {
  const idx = hash32(`${itemId}|div|${slot}|${salt}`) % DIVERGENT_DECOY_TEMPLATES.length;
  return DIVERGENT_DECOY_TEMPLATES[idx]!;
}

function applyDecoyPipeline(ref: string, itemId: string, slot: number, salt: number): string {
  let out = ref;
  let h = hash32(`${itemId}|${slot}|${salt}`);
  const steps = 3 + (h % 2);
  for (let i = 0; i < steps; i++) {
    const op = OPS[(h + i * 11 + slot * 17) % OPS.length]!;
    out = op(out);
    h = hash32(`${h}|${i}|${out.slice(0, 40)}`);
  }
  if (out.trim() === ref.trim()) {
    out = divergentDecoyLine(itemId, slot, salt);
  }
  return out;
}

/** True if `candidate` reads like the audit line plus extra clauses (comma continuation), or shares a long blind prefix with `base`. */
function isConfusableContinuation(base: string, candidate: string): boolean {
  const b = formatAnswerDisplay(base).trim();
  const c = formatAnswerDisplay(candidate).trim();
  if (c === b) return true;
  const bStem = b.replace(/[.!?]+$/, "").trim();
  if (bStem.length >= 12 && c.startsWith(bStem) && c.length > b.length) {
    const next = c.charAt(bStem.length);
    if (next === "," || next === " " || c.startsWith(`${bStem},`)) return true;
  }
  const maxCompare = Math.min(b.length, c.length, 48);
  let shared = 0;
  for (; shared < maxCompare && b[shared] === c[shared]; shared++);
  return shared >= 28 && c.length > b.length;
}

function acceptableDecoy(correct: string, chosen: string[], candidate: string): boolean {
  const d = candidate.trim();
  if (!d) return false;
  const displayKey = displayDedupeKey(d);
  if (chosen.some((x) => displayDedupeKey(x) === displayKey)) return false;
  if (isConfusableContinuation(correct, d)) return false;
  for (const prev of chosen) {
    if (isConfusableContinuation(prev, d) || isConfusableContinuation(d, prev)) return false;
  }
  return true;
}

function threeUniqueDecoys(ref: string, itemId: string): [string, string, string] {
  const correct = ref.trim();
  const seen = new Set<string>([correct]);
  const out: string[] = [];
  let salt = 0;
  while (out.length < 3 && salt < 400) {
    let d = applyDecoyPipeline(correct, itemId, out.length, salt).trim();
    salt++;
    if (!acceptableDecoy(correct, out, d)) {
      d = divergentDecoyLine(itemId, out.length, salt + 17);
      salt++;
    }
    if (!acceptableDecoy(correct, out, d)) continue;
    if (seen.has(d)) continue;
    seen.add(d);
    out.push(d);
  }
  let extra = 0;
  while (out.length < 3 && extra < 120) {
    const d = divergentDecoyLine(itemId, out.length, extra * 31 + 5);
    extra++;
    if (!acceptableDecoy(correct, out, d) || seen.has(d)) continue;
    seen.add(d);
    out.push(d);
  }
  let panic = 0;
  while (out.length < 3 && panic < 200) {
    const d = `${divergentDecoyLine(itemId, out.length + 9, panic)} Alternate filing: binder ${(panic % 9) + 1}.`;
    panic++;
    if (!acceptableDecoy(correct, out, d) || seen.has(d)) continue;
    seen.add(d);
    out.push(d);
  }
  return [out[0]!, out[1]!, out[2]!];
}

function displayDedupeKey(label: string): string {
  return formatAnswerDisplay(label).trim().toLowerCase().replace(/\s+/g, " ");
}

/**
 * Four similar positive audit-style lines; one is the completed Mar 2026 audit text.
 */
export function buildMimicOptions(referenceResponse: string, itemId: string): MimicOption[] {
  const correct = referenceResponse.trim();
  const [a, b, c] = threeUniqueDecoys(correct, itemId);
  const pool: MimicOption[] = [
    { key: "correct", label: correct },
    { key: "decoy1", label: a },
    { key: "decoy2", label: b },
    { key: "decoy3", label: c },
  ];
  const order = seededOrder(4, itemId);
  return order.map((i) => ({ ...pool[i]! }));
}

export function isCorrectSelection(key: AnswerKey): boolean {
  return key === "correct";
}
