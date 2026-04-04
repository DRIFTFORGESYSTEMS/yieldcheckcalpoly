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
  /** Shown in the UI (empty when duplicate of another choice after display normalization). */
  label: string;
  blankDuplicate?: boolean;
  /** Original line before duplicate blanking — used only to find citations in option text. */
  refScanLabel: string;
}

/** Small wording swaps: output stays a plausible positive audit-style sentence. */
type Op = (s: string) => string;

const OPS: Op[] = [
  (s) => s.replace(/\bJavier Zendejas\b/g, "Maria Lopez"),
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
    out = ref.replace(/\.$/, ", per the regional QA playbook rather than the site FSMS.");
  }
  return out;
}

function threeUniqueDecoys(ref: string, itemId: string): [string, string, string] {
  const correct = ref.trim();
  const seen = new Set<string>([correct]);
  const out: string[] = [];
  let salt = 0;
  while (out.length < 3 && salt < 200) {
    const d = applyDecoyPipeline(correct, itemId, out.length, salt).trim();
    salt++;
    if (!seen.has(d)) {
      seen.add(d);
      out.push(d);
    }
  }
  let i = 0;
  while (out.length < 3) {
    const fallback = `${correct.slice(0, -1)}, alternate evidence is filed under the ${["2024", "archive", "QA shared drive"][i % 3]} binder.`;
    i++;
    if (!seen.has(fallback)) {
      seen.add(fallback);
      out.push(fallback);
    }
  }
  return [out[0]!, out[1]!, out[2]!];
}

function displayDedupeKey(label: string): string {
  return formatAnswerDisplay(label).trim().toLowerCase().replace(/\s+/g, " ");
}

/** After shuffle: if two options show the same text once prefixes are stripped, blank extras (prefer keeping the real audit line). */
function applyDisplayDedupe(options: MimicOption[]): void {
  const byKey = new Map<string, MimicOption[]>();
  for (const o of options) {
    const k = displayDedupeKey(o.refScanLabel);
    if (!byKey.has(k)) byKey.set(k, []);
    byKey.get(k)!.push(o);
  }
  for (const group of byKey.values()) {
    if (group.length <= 1) continue;
    const keeper = group.find((o) => o.key === "correct") ?? group[0]!;
    for (const o of group) {
      if (o !== keeper) {
        o.label = "";
        o.blankDuplicate = true;
      }
    }
  }
}

/**
 * Four similar positive audit-style lines; one is the completed Mar 2026 audit text.
 */
export function buildMimicOptions(referenceResponse: string, itemId: string): MimicOption[] {
  const correct = referenceResponse.trim();
  const [a, b, c] = threeUniqueDecoys(correct, itemId);
  const pool: MimicOption[] = [
    { key: "correct", label: correct, refScanLabel: correct },
    { key: "decoy1", label: a, refScanLabel: a },
    { key: "decoy2", label: b, refScanLabel: b },
    { key: "decoy3", label: c, refScanLabel: c },
  ];
  const order = seededOrder(4, itemId);
  const shuffled = order.map((i) => ({ ...pool[i]! }));
  applyDisplayDedupe(shuffled);
  return shuffled;
}

export function isCorrectSelection(key: AnswerKey): boolean {
  return key === "correct";
}
