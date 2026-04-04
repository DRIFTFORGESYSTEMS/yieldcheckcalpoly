import { useEffect, useRef } from "react";
import { formatReferenceBody } from "./parseReferenceMarkdown";
import {
  type ReferenceBundle,
  sectionsForBundle,
} from "./referenceSources";

export interface ReferencePanelProps {
  open: boolean;
  bundle: ReferenceBundle;
  scrollToId: string | null;
  onClose: () => void;
  onBundleChange: (b: ReferenceBundle) => void;
}

export function ReferencePanel(props: ReferencePanelProps) {
  const { open, bundle, scrollToId, onClose, onBundleChange } = props;
  const panelRef = useRef<HTMLDivElement>(null);
  const sections = sectionsForBundle(bundle);

  useEffect(() => {
    if (!open || !scrollToId) return;
    const t = window.setTimeout(() => {
      const el = document.getElementById(`ref-${scrollToId}`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => window.clearTimeout(t);
  }, [open, scrollToId, bundle]);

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
      <div className="ref-panel" ref={panelRef}>
        <div className="ref-panel-head">
          <h2 className="ref-panel-title">Reference</h2>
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
        <div className="ref-scroll" tabIndex={-1}>
          {sections.map((sec) => (
            <article key={sec.id} id={`ref-${sec.id}`} className="ref-section">
              <h3 className="ref-section-title">{sec.title}</h3>
              <div className="ref-section-body">
                {formatReferenceBody(sec.body).map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
