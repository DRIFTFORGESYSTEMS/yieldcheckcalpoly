import type { ReactNode } from "react";
import type { ReferenceBundle } from "./referenceSources";

/**
 * FSMS: ranges first, then dotted versions with letter suffix (e.g. 2.1a), then plain x.y
 * so 2.10 is not split as 2.1 + 0.
 */
export const DOC_REF_RE =
  /(SOP FSMS \d+\.\d+-\d+\.\d+|SOP FSMS \d+\.\d+[a-z](?![0-9])|SOP FSMS \d+\.\d+(?![0-9a-z.])|SOP GAP \d+\.\d+|FSMS Section \d+)/g;

export interface DocNavTarget {
  bundle: ReferenceBundle;
  anchor: string;
  label: string;
}

function toFsmsAnchor(nums: string): string {
  return `fsms-${nums.replace(/\./g, "-")}`;
}

function toGapAnchor(nums: string): string {
  return `gap-${nums.replace(/\./g, "-")}`;
}

function dedupeNavTargets(list: DocNavTarget[]): DocNavTarget[] {
  const seen = new Set<string>();
  const out: DocNavTarget[] = [];
  for (const nav of list) {
    const key = `${nav.bundle}:${nav.anchor}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(nav);
  }
  return out;
}

/** Collect unique document links from prompt + audit text (e.g. for “Referenced in …”). */
export function extractDocRefsFromText(text: string): DocNavTarget[] {
  const out: DocNavTarget[] = [];
  const re = new RegExp(DOC_REF_RE.source, "g");
  for (const m of text.matchAll(re)) {
    const label = m[0]!;
    const nav = resolveDocRef(label);
    if (nav) out.push(nav);
  }
  return dedupeNavTargets(out);
}

/**
 * Picks up citations from section title/subtitle (e.g. "FSMS 2.1", "FSMS Section 4")
 * when the question body does not repeat them.
 */
export function extractDocRefsFromMeta(subtitle?: string, title?: string): DocNavTarget[] {
  const text = [subtitle, title].filter(Boolean).join(" ");
  if (!text.trim()) return [];

  const found: DocNavTarget[] = [];

  const push = (label: string) => {
    const nav = resolveDocRef(label);
    if (nav) found.push(nav);
  };

  for (const m of text.matchAll(/FSMS Section (\d+)/gi)) {
    push(`FSMS Section ${m[1]}`);
  }

  for (const m of text.matchAll(
    /(SOP FSMS \d+\.\d+-\d+\.\d+|SOP FSMS \d+\.\d+[a-z]|SOP FSMS \d+\.\d+|SOP GAP \d+\.\d+)/gi
  )) {
    push(m[1]!);
  }

  for (const m of text.matchAll(/\bFSMS (\d+\.\d+-\d+\.\d+|\d+\.\d+[a-z]|\d+\.\d+)\b/gi)) {
    push(`SOP FSMS ${m[1]}`);
  }

  return dedupeNavTargets(found);
}

/** All document links for a checklist row (body text + section headings). */
export function extractDocRefsForItem(
  prompt: string,
  referenceResponse: string,
  sectionTitle?: string,
  sectionSubtitle?: string
): DocNavTarget[] {
  const fromBody = extractDocRefsFromText(`${prompt}\n${referenceResponse}`);
  const fromMeta = extractDocRefsFromMeta(sectionSubtitle, sectionTitle);
  return dedupeNavTargets([...fromBody, ...fromMeta]);
}

/**
 * Appends FSMS / GAP citation labels not already in the prompt so `RichDocText` renders inline links.
 * (Many prompts omit SOP ids that appear only in the audit response.)
 */
export function augmentPromptWithDocRefs(prompt: string, refs: DocNavTarget[]): string {
  if (!refs.length) return prompt;
  const missing = refs.filter((r) => !prompt.includes(r.label));
  if (!missing.length) return prompt;
  const suffix = missing.map((r) => r.label).join(" · ");
  const base = prompt.trimEnd();
  const joiner = /[.!?]\s*$/.test(base) ? " " : ". ";
  return `${base}${joiner}${suffix}`;
}

export function resolveDocRef(label: string): DocNavTarget | null {
  let m = label.match(/^SOP FSMS (\d+\.\d+-\d+\.\d+)$/);
  if (m) return { bundle: "fsms", anchor: toFsmsAnchor(m[1]!), label };
  m = label.match(/^SOP FSMS (\d+\.\d+[a-z])$/);
  if (m) return { bundle: "fsms", anchor: toFsmsAnchor(m[1]!), label };
  m = label.match(/^SOP FSMS (\d+\.\d+)$/);
  if (m) return { bundle: "fsms", anchor: toFsmsAnchor(m[1]!), label };
  m = label.match(/^SOP GAP (\d+\.\d+)$/);
  if (m) return { bundle: "gap", anchor: toGapAnchor(m[1]!), label };
  m = label.match(/^FSMS Section (\d+)$/);
  if (m) return { bundle: "fsms", anchor: `fsms-section-${m[1]!}`, label };
  return null;
}

export function RichDocText(props: {
  text: string;
  onOpenRef: (target: DocNavTarget) => void;
}): ReactNode {
  const { text, onOpenRef } = props;
  const parts = text.split(DOC_REF_RE);
  return parts.map((part, i) => {
    if (i % 2 === 0) {
      return part ? <span key={i}>{part}</span> : null;
    }
    const nav = resolveDocRef(part);
    if (!nav) return <span key={i}>{part}</span>;
    return (
      <button
        key={i}
        type="button"
        className="doc-inline-link"
        onClick={() => onOpenRef(nav)}
      >
        {part}
      </button>
    );
  });
}
