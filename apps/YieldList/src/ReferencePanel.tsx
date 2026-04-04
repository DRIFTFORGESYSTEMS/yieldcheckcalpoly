import { useEffect, useRef } from "react";
import {
  type ReferenceBundle,
  sectionsForBundle,
} from "./referenceSources";

export interface ReferencePanelProps {
  open: boolean;
  bundle: ReferenceBundle;
  scrollToId: string | null;
  /** Increment on each navigation so repeated opens to different sections always scroll + re-highlight. */
  scrollGeneration?: number;
  onClose: () => void;
  onBundleChange: (b: ReferenceBundle) => void;
}

export function ReferencePanel(props: ReferencePanelProps) {
  const { open, bundle, scrollToId, scrollGeneration = 0, onClose, onBundleChange } = props;
  const scrollRef = useRef<HTMLDivElement>(null);
  const sections = sectionsForBundle(bundle);
  const jumpTargetId =
    open && scrollToId && sections.some((s) => s.id === scrollToId) ? scrollToId : null;

  useEffect(() => {
    if (!open) return;
    const container = scrollRef.current;
    if (!container) return;
    if (!scrollToId || !sections.some((s) => s.id === scrollToId)) {
      if (!scrollToId) container.scrollTop = 0;
      return;
    }
    const id = `ref-${scrollToId}`;
    const scrollTargetIntoView = () => {
      const target = document.getElementById(id);
      if (!target || !container.contains(target)) return;
      const pad = 10;
      const cRect = container.getBoundingClientRect();
      const tRect = target.getBoundingClientRect();
      const delta = tRect.top - cRect.top + container.scrollTop - pad;
      container.scrollTo({ top: Math.max(0, delta), behavior: "smooth" });
    };
    const t1 = window.setTimeout(scrollTargetIntoView, 50);
    const t2 = window.setTimeout(scrollTargetIntoView, 280);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [open, scrollToId, bundle, scrollGeneration, sections]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="ref-overlay" role="dialog" aria-modal="true" aria-label="Reference documents">
      <button type="button" className="ref-backdrop" aria-label="Close reference" onClick={onClose} />
      <div className="ref-panel ref-panel-full">
        <div className="ref-panel-head">
          <div className="ref-panel-head-text">
            <h2 className="ref-panel-title">Reference documents</h2>
            <p className="ref-panel-sub">
              Full FSMS and SOP GAP source files (as in <code>Files/FSMS</code> and{" "}
              <code>Files/SOP GAP</code>)
            </p>
          </div>
          <button type="button" className="ref-close btn secondary" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="ref-tabs" role="tablist" aria-label="Document bundle">
          <button
            type="button"
            role="tab"
            aria-selected={bundle === "fsms"}
            className={`ref-tab ${bundle === "fsms" ? "ref-tab-active" : ""}`}
            onClick={() => onBundleChange("fsms")}
          >
            FSMS
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bundle === "gap"}
            className={`ref-tab ${bundle === "gap" ? "ref-tab-active" : ""}`}
            onClick={() => onBundleChange("gap")}
          >
            SOP GAP
          </button>
        </div>
        <div ref={scrollRef} className="ref-scroll" tabIndex={-1}>
          {sections.length === 0 ? (
            <p className="ref-empty-hint">
              No documents loaded. Copy your <strong>.docx</strong>, <strong>.xlsx</strong>, and{" "}
              <strong>.doc</strong> files into <code>apps/YieldList/Files/FSMS</code> and{" "}
              <code>apps/YieldList/Files/SOP GAP</code>, then run{" "}
              <code>npm run extract-docs</code> in this app folder, and rebuild or refresh dev.
            </p>
          ) : (
            sections.map((sec) => (
              <article
                key={
                  jumpTargetId === sec.id
                    ? `${sec.id}-jump-${scrollGeneration}`
                    : sec.id
                }
                id={`ref-${sec.id}`}
                className={`ref-section${jumpTargetId === sec.id ? " ref-section--jump-target" : ""}`}
              >
                <h3 className="ref-section-title">{sec.title}</h3>
                {sec.sourceFile ? (
                  <p className="ref-section-file">
                    <span className="ref-section-file-label">File:</span> {sec.sourceFile}
                  </p>
                ) : null}
                <div
                  className="ref-section-body ref-doc-html"
                  dangerouslySetInnerHTML={{ __html: sec.html }}
                />
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
