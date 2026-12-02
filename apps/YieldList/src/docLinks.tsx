import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { sectionsForBundle, type ReferenceBundle } from "./referenceSources";

/**
 * FSMS: ranges first, then dotted versions with letter suffix (e.g. 2.1a), then plain x.y
 * so 2.10 is not split as 2.1 + 0.
 * Also: "GAP x.y", bare "FSMS x.y" (not after SOP), "SOP x.y" → GAP, "FSMS Section n".
 */
const DOC_REF_SOURCE =
  "SOP FSMS \\d+\\.\\d+-\\d+\\.\\d+" +
  "|SOP FSMS \\d+\\.\\d+[a-z](?![0-9])" +
  "|SOP FSMS \\d+\\.\\d+(?![0-9a-z]|\\.[0-9])" +
  "|SOP GAP \\d+\\.\\d+(?![0-9a-z]|\\.[0-9])" +
  "|GAP \\d+\\.\\d+(?![0-9a-z]|\\.[0-9])" +
  "|FSMS Section \\d+" +
  "|(?<![\\w/])FSMS \\d+\\.\\d+-\\d+\\.\\d+(?![0-9a-z]|\\.[0-9])" +
  "|(?<![\\w/])FSMS \\d+\\.\\d+[a-z](?![0-9])" +
  "|(?<![\\w/])FSMS \\d+\\.\\d+(?![0-9a-z]|\\.[0-9])" +
  "|(?<![\\w/])SOP \\d+\\.\\d+(?![0-9a-z]|\\.[0-9])(?! FSMS)(?! GAP)";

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

const VALID_REF_ANCHORS: Record<ReferenceBundle, Set<string>> = {
  fsms: new Set(sectionsForBundle("fsms").map((s) => s.id)),
  gap: new Set(sectionsForBundle("gap").map((s) => s.id)),
};

const FSMS_SECTION_START: Record<string, string> = {
  "1": "fsms-1-1",
  "2": "fsms-2-1",
  "3": "fsms-3-1-3-2",
  "4": "fsms-4-1",
  "5": "fsms-5-1",
  "6": "fsms-6-1",
  "7": "fsms-7-1",
  "8": "fsms-8-1",
};

function toExistingNav(bundle: ReferenceBundle, anchor: string, label: string): DocNavTarget | null {
  if (!VALID_REF_ANCHORS[bundle].has(anchor)) return null;
  return { bundle, anchor, label };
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

const ITEM_FALLBACK_DOCS: Record<string, DocNavTarget[]> = {
  m1: [{ bundle: "fsms", anchor: "fsms-1-1", label: "SOP FSMS 1.1" }],
  m2: [{ bundle: "fsms", anchor: "fsms-1-2", label: "SOP FSMS 1.2" }],
  m3: [{ bundle: "fsms", anchor: "fsms-1-3", label: "SOP FSMS 1.3" }],
  m4: [{ bundle: "fsms", anchor: "fsms-1-4", label: "SOP FSMS 1.4" }],
  m5: [{ bundle: "fsms", anchor: "fsms-1-5", label: "SOP FSMS 1.5" }],
  m6: [
    { bundle: "fsms", anchor: "fsms-1-5", label: "SOP FSMS 1.5" },
    { bundle: "fsms", anchor: "fsms-2-1", label: "SOP FSMS 2.1" },
  ],
  d1: [{ bundle: "fsms", anchor: "fsms-2-1", label: "SOP FSMS 2.1" }],
  d2: [{ bundle: "fsms", anchor: "fsms-2-1", label: "SOP FSMS 2.1" }],
  d3: [{ bundle: "fsms", anchor: "fsms-2-1", label: "SOP FSMS 2.1" }],
  d4: [{ bundle: "fsms", anchor: "fsms-2-1", label: "SOP FSMS 2.1" }],
  d5: [{ bundle: "fsms", anchor: "fsms-2-1", label: "SOP FSMS 2.1" }],
  s1: [{ bundle: "fsms", anchor: "fsms-3-1-3-2", label: "SOP FSMS 3.1-3.2" }],
  s2: [{ bundle: "fsms", anchor: "fsms-3-1-3-2", label: "SOP FSMS 3.1-3.2" }],
  s3: [{ bundle: "fsms", anchor: "fsms-3-3", label: "SOP FSMS 3.3" }],
  s4: [{ bundle: "fsms", anchor: "fsms-3-3", label: "SOP FSMS 3.3" }],
  a1: [{ bundle: "fsms", anchor: "fsms-4-1", label: "SOP FSMS 4.1" }],
  a2: [{ bundle: "fsms", anchor: "fsms-4-2", label: "SOP FSMS 4.2" }],
  a3: [
    { bundle: "fsms", anchor: "fsms-1-5", label: "SOP FSMS 1.5" },
    { bundle: "fsms", anchor: "fsms-4-2", label: "SOP FSMS 4.2" },
  ],
  a4: [{ bundle: "fsms", anchor: "fsms-4-4", label: "SOP FSMS 4.4" }],
  e1: [{ bundle: "fsms", anchor: "fsms-4-4", label: "SOP FSMS 4.4" }],
  p1: [{ bundle: "fsms", anchor: "fsms-5-3", label: "SOP FSMS 5.3" }],
  p2: [{ bundle: "fsms", anchor: "fsms-5-3", label: "SOP FSMS 5.3" }],
  p3: [{ bundle: "fsms", anchor: "fsms-5-1", label: "SOP FSMS 5.1" }],
  p4: [{ bundle: "fsms", anchor: "fsms-5-5", label: "SOP FSMS 5.5" }],
  u1: [{ bundle: "fsms", anchor: "fsms-6-3", label: "SOP FSMS 6.3" }],
  u2: [{ bundle: "fsms", anchor: "fsms-6-1", label: "SOP FSMS 6.1" }],
  u3: [{ bundle: "fsms", anchor: "fsms-6-1", label: "SOP FSMS 6.1" }],
  u4: [
    { bundle: "fsms", anchor: "fsms-6-3", label: "SOP FSMS 6.3" },
    { bundle: "fsms", anchor: "fsms-6-1", label: "SOP FSMS 6.1" },
  ],
  l1: [
    { bundle: "fsms", anchor: "fsms-6-1", label: "SOP FSMS 6.1" },
    { bundle: "gap", anchor: "gap-3-0", label: "SOP GAP 3.0" },
  ],
  t1: [
    { bundle: "fsms", anchor: "fsms-7-1", label: "SOP FSMS 7.1" },
    { bundle: "fsms", anchor: "fsms-7-1a", label: "SOP FSMS 7.1a" },
  ],
  t2: [{ bundle: "fsms", anchor: "fsms-7-2", label: "SOP FSMS 7.2" }],
  t3: [{ bundle: "fsms", anchor: "fsms-7-2", label: "SOP FSMS 7.2" }],
  f1: [{ bundle: "fsms", anchor: "fsms-8-1", label: "SOP FSMS 8.1" }],
  f2: [{ bundle: "gap", anchor: "gap-6-0", label: "SOP GAP 6.0" }],
  f3: [{ bundle: "gap", anchor: "gap-6-0", label: "SOP GAP 6.0" }],
  f4: [{ bundle: "fsms", anchor: "fsms-8-4", label: "SOP FSMS 8.4" }],
  f5: [{ bundle: "gap", anchor: "gap-6-0", label: "SOP GAP 6.0" }],
};

export function extractDocRefsForItem(
  prompt: string,
  referenceResponse: string,
  sectionTitle?: string,
  sectionSubtitle?: string,
  itemId?: string
): DocNavTarget[] {
  const fromBody = extractDocRefsFromText(`${prompt}\n${referenceResponse}`);
  if (fromBody.length > 0) {
    if (itemId === "t1") {
      const extra = toExistingNav("fsms", "fsms-7-1a", "SOP FSMS 7.1a");
      return dedupeNavTargets(extra ? [...fromBody, extra] : fromBody);
    }
    return dedupeNavTargets(fromBody);
  }
  const fallbacks = itemId ? ITEM_FALLBACK_DOCS[itemId] : undefined;
  if (fallbacks && fallbacks.length > 0) {
    return dedupeNavTargets(
      fallbacks
        .map((t) => toExistingNav(t.bundle, t.anchor, t.label))
        .filter((t): t is DocNavTarget => t !== null)
    );
  }
  const fromMeta = extractDocRefsFromMeta(sectionSubtitle, sectionTitle);
  if (fromMeta.length > 0) return fromMeta;
  return [];
}

export function resolveDocRef(label: string): DocNavTarget | null {
  let m = label.match(/^SOP FSMS (\d+\.\d+-\d+\.\d+)$/);
  if (m) return toExistingNav("fsms", toFsmsAnchor(m[1]!), label);
  m = label.match(/^SOP FSMS (\d+\.\d+[a-z])$/);
  if (m) return toExistingNav("fsms", toFsmsAnchor(m[1]!), label);
  m = label.match(/^SOP FSMS (\d+\.\d+)$/);
  if (m) return toExistingNav("fsms", toFsmsAnchor(m[1]!), label);
  m = label.match(/^SOP GAP (\d+\.\d+)$/);
  if (m) return toExistingNav("gap", toGapAnchor(m[1]!), label);
  m = label.match(/^FSMS Section (\d+)$/);
  if (m) {
    const anchor = FSMS_SECTION_START[m[1]!];
    return anchor ? toExistingNav("fsms", anchor, label) : null;
  }
  return null;
}

export function RichDocText(props: {
  text: string;
  onOpenRef: (target: DocNavTarget) => void;
  /** Use inside a parent <button> — renders span + stopPropagation (valid HTML). */
  linksAsSpan?: boolean;
}): ReactNode {
  const { text, onOpenRef, linksAsSpan } = props;
  const re = new RegExp(`(${DOC_REF_SOURCE})`, "gi");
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
