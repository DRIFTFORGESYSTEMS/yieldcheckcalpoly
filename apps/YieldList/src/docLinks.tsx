import type { ReactNode } from "react";
import type { ReferenceBundle } from "./referenceSources";

const DOC_REF_RE =
  /(SOP FSMS \d+\.\d+-\d+\.\d+|SOP FSMS \d+\.\d+|SOP GAP \d+\.\d+|FSMS Section \d+)/g;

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

export function resolveDocRef(label: string): DocNavTarget | null {
  let m = label.match(/^SOP FSMS (\d+\.\d+-\d+\.\d+|\d+\.\d+)$/);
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
