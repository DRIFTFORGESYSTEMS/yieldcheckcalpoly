import { useCallback, useEffect, useMemo, useState } from "react";
import { AUDIT_META, SECTIONS, allItemIds } from "./auditData";
import {
  buildMimicOptions,
  type AnswerKey,
  isCorrectSelection,
} from "./optionBuilder";
import { RichDocText, type DocNavTarget } from "./docLinks";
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

  const onOpenRefTarget = useCallback((t: DocNavTarget) => {
    openRef(t.bundle, t.anchor);
  }, [openRef]);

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
          <p className="eyebrow">Internal audit checklist</p>
          <h1 className="hero-title">{AUDIT_META.title}</h1>
          <p className="hero-sub">
            {AUDIT_META.location} · {AUDIT_META.period}
          </p>
          <p className="hero-note">{AUDIT_META.conductedNote}</p>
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
              Reference: FSMS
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
              Reference: SOP GAP
            </button>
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
              Correct so far: {correctCount} / {answered} answered
            </p>
          ) : null}
        </div>
      </header>

      <main className="main wizard-main">
        <p className="disclaimer">
          One question per screen. Tap the answer that matches the completed March 2026 audit record.
          Other choices are meant to sound similar. Use{" "}
          <button type="button" className="linkish" onClick={() => openRef("fsms", "fsms-intro")}>
            FSMS
          </button>{" "}
          or{" "}
          <button type="button" className="linkish" onClick={() => openRef("gap", "gap-intro")}>
            SOP GAP
          </button>{" "}
          any time.
        </p>

        {item ? (
          <div className="wizard-card">
            <div className="wizard-meta">
              <span className="wizard-section-pill">{item.sectionTitle}</span>
              {item.sectionSubtitle ? (
                <span className="wizard-section-sub">{item.sectionSubtitle}</span>
              ) : null}
            </div>
            <div className="wizard-prompt">
              <RichDocText text={item.prompt} onOpenRef={onOpenRefTarget} />
            </div>

            <fieldset className="wizard-choices">
              <legend className="sr-only">Choose the response that matches the audit record</legend>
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
                    <span className="wizard-choice-label">
                      <RichDocText text={opt.label} onOpenRef={onOpenRefTarget} />
                    </span>
                  </button>
                );
              })}
            </fieldset>

            {chosen != null ? (
              <div
                className={`verdict-banner ${gotItRight ? "verdict-banner-ok" : "verdict-banner-bad"}`}
                role="status"
                aria-live="polite"
              >
                {gotItRight ? (
                  <p className="verdict-banner-text">Correct — that matches the audit file.</p>
                ) : (
                  <div className="verdict-banner-text">
                    <strong>Correct answer:</strong>{" "}
                    <span className="verdict-inline">
                      <RichDocText text={item.referenceResponse.trim()} onOpenRef={onOpenRefTarget} />
                    </span>
                  </div>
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
