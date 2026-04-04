import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import type { ReferenceBundle } from "./referenceSources";

/**
 * FSMS: ranges first, then dotted versions with letter suffix (e.g. 2.1a), then plain x.y
 * so 2.10 is not split as 2.1 + 0.
 * Also: "GAP x.y", bare "FSMS x.y" (not after SOP), "SOP x.y" → GAP, "FSMS Section n".
 */
const DOC_REF_SOURCE =
  "SOP FSMS \\d+\\.\\d+-\\d+\\.\\d+" +
  "|SOP FSMS \\d+\\.\\d+[a-z](?![0-9])" +
  "|SOP FSMS \\d+\\.\\d+(?![0-9a-z.])" +
  "|SOP GAP \\d+\\.\\d+" +
  "|GAP \\d+\\.\\d+(?!\\d)" +
  "|FSMS Section \\d+" +
  "|(?<![\\w/])FSMS \\d+\\.\\d+-\\d+\\.\\d+(?![0-9a-z.])" +
  "|(?<![\\w/])FSMS \\d+\\.\\d+[a-z](?![0-9])" +
  "|(?<![\\w/])FSMS \\d+\\.\\d+(?![0-9a-z.])" +
  "|(?<![\\w/])SOP \\d+\\.\\d+(?![0-9a-z.])(?! FSMS)(?! GAP)";

export const DOC_REF_RE = new RegExp(DOC_REF_SOURCE, "gi");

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

function normalizeRefLabel(raw: string): string {
  const s = raw.trim();
  if (/^GAP \d+\.\d+$/i.test(s)) {
    return `SOP GAP ${s.replace(/^GAP\s+/i, "")}`;
  }
  if (/^FSMS Section \d+$/i.test(s)) return s;
  if (/^SOP FSMS /i.test(s) || /^SOP GAP /i.test(s)) return s;
  if (/^FSMS \d/i.test(s)) {
    return `SOP ${s}`;
  }
  if (/^SOP \d+\.\d+$/i.test(s)) {
    return `SOP GAP ${s.replace(/^SOP\s+/i, "")}`;
  }
  return s;
}

/** Collect unique document links from prompt + audit text (e.g. for “Referenced in …”). */
export function extractDocRefsFromText(text: string): DocNavTarget[] {
  const out: DocNavTarget[] = [];
  const re = new RegExp(DOC_REF_SOURCE, "gi");
  for (const m of text.matchAll(re)) {
    const label = m[0]!;
    const nav = resolveDocRef(normalizeRefLabel(label));
    if (nav) out.push({ ...nav, label: m[0]!.trim() });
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

  for (const m of text.matchAll(/\bGAP (\d+\.\d+)\b/gi)) {
    push(`SOP GAP ${m[1]}`);
  }

  return dedupeNavTargets(found);
}

/** When nothing in the question text resolves to a bundle anchor, map the audit section to a primary SOP. */
const SECTION_FALLBACK_DOC: Record<string, DocNavTarget> = {
  management: { bundle: "fsms", anchor: "fsms-1-1", label: "SOP FSMS 1.1" },
  documents: { bundle: "fsms", anchor: "fsms-2-1", label: "SOP FSMS 2.1" },
  sops: { bundle: "fsms", anchor: "fsms-3-1-3-2", label: "SOP FSMS 3.1-3.2" },
  audits: { bundle: "fsms", anchor: "fsms-4-1", label: "SOP FSMS 4.1" },
  equipment: { bundle: "gap", anchor: "gap-7-0", label: "SOP GAP 7.0" },
  product: { bundle: "fsms", anchor: "fsms-5-3", label: "SOP FSMS 5.3" },
  suppliers: { bundle: "fsms", anchor: "fsms-6-3", label: "SOP FSMS 6.3" },
  lab: { bundle: "fsms", anchor: "fsms-5-3", label: "SOP FSMS 5.3" },
  trace: { bundle: "fsms", anchor: "fsms-7-1", label: "SOP FSMS 7.1" },
  defense: { bundle: "fsms", anchor: "fsms-8-1", label: "SOP FSMS 8.1" },
};

/** All document links for a checklist row (body + headings + answer option text). */
export function extractDocRefsForItem(
  prompt: string,
  referenceResponse: string,
  sectionTitle?: string,
  sectionSubtitle?: string,
  optionLabels?: string[],
  sectionId?: string
): DocNavTarget[] {
  const fromBody = extractDocRefsFromText(`${prompt}\n${referenceResponse}`);
  const fromMeta = extractDocRefsFromMeta(sectionSubtitle, sectionTitle);
  const fromOpts =
    optionLabels && optionLabels.length > 0
      ? dedupeNavTargets(optionLabels.flatMap((t) => extractDocRefsFromText(t)))
      : [];
  const merged = dedupeNavTargets([...fromBody, ...fromMeta, ...fromOpts]);
  if (merged.length > 0) return merged;
  if (sectionId && SECTION_FALLBACK_DOC[sectionId]) {
    return [SECTION_FALLBACK_DOC[sectionId]!];
  }
  return [];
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
  /** Use inside a parent <button> — renders span + stopPropagation (valid HTML). */
  linksAsSpan?: boolean;
}): ReactNode {
  const { text, onOpenRef, linksAsSpan } = props;
  const re = new RegExp(DOC_REF_SOURCE, "gi");
  const parts = text.split(re);
  return parts.map((part, i) => {
    if (i % 2 === 0) {
      return part ? <span key={i}>{part}</span> : null;
    }
    const nav = resolveDocRef(normalizeRefLabel(part));
    if (!nav) return <span key={i}>{part}</span>;
    const open = (e: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
      e.stopPropagation();
      onOpenRef({ ...nav, label: part.trim() });
    };
    if (linksAsSpan) {
      return (
        <span
          key={i}
          role="link"
          tabIndex={0}
          className="doc-inline-link doc-inline-link--nested"
          onClick={open}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              open(e);
            }
          }}
        >
          {part}
        </span>
      );
    }
    return (
      <button
        key={i}
        type="button"
        className="doc-inline-link"
        onClick={() => onOpenRef({ ...nav, label: part.trim() })}
      >
        {part}
      </button>
    );
  });
}
