import { useCallback, useEffect, useMemo, useState } from "react";
import { AUDIT_META, SECTIONS, allItemIds } from "./auditData";
import {
  buildMimicOptions,
  type AnswerKey,
  isCorrectSelection,
} from "./optionBuilder";
import { extractDocRefsFromText } from "./docLinks";
import { ReferencePanel } from "./ReferencePanel";
import type { ReferenceBundle } from "./referenceSources";

const STORAGE_KEY = "yieldlist-module1-coachella-2026-v4";

type Persisted = {
  answers: Record<string, AnswerKey>;
  step: number;
};

function loadState(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { answers: {}, step: 0 };
    const p = JSON.parse(raw) as Record<string, unknown>;
    const answers: Record<string, AnswerKey> = {};
    if (p.answers && typeof p.answers === "object" && p.answers !== null) {
      const a = p.answers as Record<string, string>;
      for (const id of allItemIds()) {
        const v = a[id];
        if (v === "correct" || v === "decoy1" || v === "decoy2" || v === "decoy3") {
          answers[id] = v;
        }
      }
    }
    let step = 0;
    if (typeof p.step === "number" && Number.isFinite(p.step)) {
      step = Math.max(0, Math.floor(p.step));
    }
    return { answers, step };
  } catch {
    return { answers: {}, step: 0 };
  }
}

export type FlatItem = {
  id: string;
  prompt: string;
  referenceResponse: string;
  sectionId: string;
  sectionTitle: string;
  sectionSubtitle?: string;
  globalIndex: number;
};

export default function App() {
  const flatItems = useMemo<FlatItem[]>(() => {
    let g = 0;
    return SECTIONS.flatMap((section) =>
      section.items.map((item) => {
        const cur = g++;
        return {
          ...item,
          sectionId: section.id,
          sectionTitle: section.title,
          sectionSubtitle: section.subtitle,
          globalIndex: cur,
        };
      })
    );
  }, []);

  const [{ answers, step }, setPersisted] = useState<Persisted>(() => loadState());

  useEffect(() => {
    const serial: Persisted = {
      answers,
      step: Math.min(step, Math.max(0, flatItems.length - 1)),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serial));
  }, [answers, step, flatItems.length]);

  const safeStep = Math.min(step, Math.max(0, flatItems.length - 1));
  const item = flatItems[safeStep];
  const total = flatItems.length;

  const setChoice = useCallback((id: string, c: AnswerKey) => {
    setPersisted((prev) => ({ ...prev, answers: { ...prev.answers, [id]: c } }));
  }, []);

  const clearAll = useCallback(() => {
    setPersisted({ answers: {}, step: 0 });
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const answered = useMemo(
    () => allItemIds().filter((id) => answers[id] != null).length,
    [answers]
  );

  const correctCount = useMemo(
    () =>
      allItemIds().filter((id) => {
        const a = answers[id];
        return a != null && isCorrectSelection(a);
      }).length,
    [answers]
  );

  const exportJson = useCallback(() => {
    const payload = {
      meta: AUDIT_META,
      completedAt: new Date().toISOString(),
      answers,
      step: safeStep,
      score: { correct: correctCount, answered },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "module1-audit-coachella-2026.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }, [answers, correctCount, answered, safeStep]);

  const [refOpen, setRefOpen] = useState(false);
  const [refBundle, setRefBundle] = useState<ReferenceBundle>("fsms");
  const [refScrollId, setRefScrollId] = useState<string | null>(null);

  const openRef = useCallback((bundle: ReferenceBundle, anchor: string) => {
    setRefBundle(bundle);
    setRefScrollId(anchor);
    setRefOpen(true);
  }, []);

  const docRefsForItem = useMemo(() => {
    if (!item) return [];
    return extractDocRefsFromText(`${item.prompt}\n${item.referenceResponse}`);
  }, [item]);

  const chosen = item ? answers[item.id] : undefined;
  const gotItRight = chosen != null && isCorrectSelection(chosen);
  const options = item ? buildMimicOptions(item.referenceResponse, item.id) : [];

  const goNext = useCallback(() => {
    setPersisted((prev) => ({
      ...prev,
      step: Math.min(prev.step + 1, Math.max(0, flatItems.length - 1)),
    }));
  }, [flatItems.length]);

  const goPrev = useCallback(() => {
    setPersisted((prev) => ({ ...prev, step: Math.max(0, prev.step - 1) }));
  }, []);

  const pct = total ? Math.round(((safeStep + 1) / total) * 100) : 0;
  const isLast = safeStep >= total - 1;

  const [moduleComplete, setModuleComplete] = useState(false);
  useEffect(() => {
    setModuleComplete(false);
  }, [safeStep]);

  const handleConfirmNext = useCallback(() => {
    if (isLast) {
      setModuleComplete(true);
      return;
    }
    goNext();
  }, [isLast, goNext]);

  return (
    <div className="app">
      <header className="hero">
        <div className="hero-inner">
          <div className="hero-top-row">
            <div className="hero-top-main">
              <p className="eyebrow">Internal audit checklist</p>
              <h1 className="hero-title">{AUDIT_META.title}</h1>
              <p className="hero-sub">
                {AUDIT_META.location} · {AUDIT_META.period} · {AUDIT_META.conductedNote}
              </p>
            </div>
            <div className="hero-ref-row">
              <button
                type="button"
                className="btn secondary hero-ref-btn"
                onClick={() => {
                  setRefBundle("fsms");
                  setRefScrollId(null);
                  setRefOpen(true);
                }}
              >
                FSMS doc
              </button>
              <button
                type="button"
                className="btn secondary hero-ref-btn"
                onClick={() => {
                  setRefBundle("gap");
                  setRefScrollId(null);
                  setRefOpen(true);
                }}
              >
                SOP GAP doc
              </button>
            </div>
          </div>
          <div className="progress-wrap" aria-label="Question progress">
            <div className="progress-label">
              <span>Question</span>
              <span className="progress-count">
                {total ? safeStep + 1 : 0} / {total}
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
          {answered > 0 ? (
            <p className="score-line" aria-live="polite">
              Correct: {correctCount} / {answered}
            </p>
          ) : null}
        </div>
      </header>

      <main className="main wizard-main">
        <p className="disclaimer disclaimer-compact">
          Tap the line that matches the March 2026 audit. Top buttons open the full reference documents.
        </p>

        {item ? (
          <div className="wizard-card">
            <div className="wizard-meta">
              <span className="wizard-section-pill">{item.sectionTitle}</span>
              {item.sectionSubtitle ? (
                <span className="wizard-section-sub">{item.sectionSubtitle}</span>
              ) : null}
            </div>
            <div className="wizard-prompt">{item.prompt}</div>
            {docRefsForItem.length > 0 ? (
              <div className="wizard-doc-refs" role="navigation" aria-label="Document references">
                <span className="wizard-doc-refs-label">Referenced in</span>
                <span className="wizard-doc-refs-list">
                  {docRefsForItem.map((r, i) => (
                    <span key={`${r.bundle}-${r.anchor}`} className="wizard-doc-ref-wrap">
                      {i > 0 ? <span className="wizard-doc-ref-sep"> · </span> : null}
                      <button
                        type="button"
                        className="wizard-doc-ref-btn"
                        onClick={() => openRef(r.bundle, r.anchor)}
                      >
                        {r.label}
                      </button>
                    </span>
                  ))}
                </span>
              </div>
            ) : null}

            <div className="wizard-choices" role="group" aria-label="Answer choices">
              {options.map((opt) => {
                const isSelected = chosen === opt.key;
                const isCorrectOpt = opt.key === "correct";
                const showVerdict = chosen != null;

                const cls = ["wizard-choice-btn"];
                if (isSelected) cls.push("wizard-choice-btn-selected");
                if (showVerdict && isCorrectOpt) cls.push("wizard-choice-btn-correct");
                if (showVerdict && !isCorrectOpt && isSelected) cls.push("wizard-choice-btn-wrong");

                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={cls.join(" ")}
                    aria-pressed={isSelected}
                    onClick={() => setChoice(item.id, opt.key)}
                  >
                    <span className="wizard-choice-label">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {chosen != null ? (
              <div
                className={`verdict-banner ${gotItRight ? "verdict-banner-ok" : "verdict-banner-bad"}`}
                role="status"
                aria-live="polite"
              >
                {gotItRight ? (
                  <p className="verdict-banner-text">Correct — that matches the audit file.</p>
                ) : (
                  <p className="verdict-banner-text">
                    <strong>Correct answer:</strong> {item.referenceResponse.trim()}
                  </p>
                )}
              </div>
            ) : null}

            {chosen != null && !moduleComplete ? (
              <div className="confirm-block">
                <button type="button" className="btn confirm-next" onClick={handleConfirmNext}>
                  {isLast ? "Confirm and finish" : "Confirm and next"}
                </button>
                <p className="confirm-ack">
                  By continuing, you confirm you have read the feedback above and understand which
                  line matches the audit record for this question.
                </p>
              </div>
            ) : null}

            {moduleComplete && isLast ? (
              <div className="wizard-complete" role="status">
                <p className="wizard-complete-title">You&apos;ve reached the end of this module.</p>
                <p className="wizard-complete-sub">
                  Use <strong>Export JSON</strong> or <strong>Print / PDF</strong> below if you need a record.
                </p>
              </div>
            ) : null}
          </div>
        ) : null}
      </main>

      <footer className="toolbar">
        <button type="button" className="btn secondary" onClick={goPrev} disabled={safeStep <= 0}>
          Previous
        </button>
        <button type="button" className="btn secondary" onClick={clearAll}>
          Clear all
        </button>
        <button type="button" className="btn primary" onClick={exportJson}>
          Export JSON
        </button>
        <button type="button" className="btn secondary" onClick={() => window.print()}>
          Print / PDF
        </button>
      </footer>

      <ReferencePanel
        open={refOpen}
        bundle={refBundle}
        scrollToId={refScrollId}
        onClose={() => {
          setRefOpen(false);
          setRefScrollId(null);
        }}
        onBundleChange={(b) => {
          setRefBundle(b);
          setRefScrollId(null);
        }}
      />
    </div>
  );
}
