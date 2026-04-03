import { useCallback, useEffect, useMemo, useState } from "react";
import { AUDIT_META, SECTIONS, allItemIds } from "./auditData";
import {
  buildMimicOptions,
  type AnswerKey,
  isCorrectSelection,
} from "./optionBuilder";

const STORAGE_KEY = "yieldlist-module1-coachella-2026-v2";

function loadState(): Record<string, AnswerKey | undefined> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as Record<string, string>;
    const out: Record<string, AnswerKey | undefined> = {};
    for (const id of allItemIds()) {
      const v = p[id];
      if (v === "correct" || v === "decoy1" || v === "decoy2" || v === "decoy3") {
        out[id] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export default function App() {
  const [answers, setAnswers] = useState<Record<string, AnswerKey | undefined>>(() =>
    loadState()
  );

  useEffect(() => {
    const serial: Record<string, string> = {};
    for (const id of allItemIds()) {
      const v = answers[id];
      if (v) serial[id] = v;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serial));
  }, [answers]);

  const total = allItemIds().length;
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

  const setChoice = useCallback((id: string, c: AnswerKey) => {
    setAnswers((prev) => ({ ...prev, [id]: c }));
  }, []);

  const clearAll = useCallback(() => {
    setAnswers({});
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const exportJson = useCallback(() => {
    const payload = {
      meta: AUDIT_META,
      completedAt: new Date().toISOString(),
      answers,
      score: { correct: correctCount, total },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "module1-audit-coachella-2026.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }, [answers, correctCount, total]);

  const pct = total ? Math.round((answered / total) * 100) : 0;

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
          <div className="progress-wrap" aria-label="Completion progress">
            <div className="progress-label">
              <span>Progress</span>
              <span className="progress-count">
                {answered} / {total}
              </span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>
          {answered > 0 ? (
            <p className="score-line" aria-live="polite">
              Responses matching audit file: {correctCount} / {answered} selected
            </p>
          ) : null}
        </div>
      </header>

      <main className="main">
        <p className="disclaimer">
          Each question lists four realistic audit-style responses. One option matches the completed
          March 2026 audit record; the others are similar in tone but incorrect. Requirement wording
          in the source Word file was mostly embedded as images, so prompts are paraphrased to align
          with those records.
        </p>

        {SECTIONS.map((section) => (
          <section key={section.id} className="section" id={`sec-${section.id}`}>
            <div className="section-head">
              <h2 className="section-title">{section.title}</h2>
              {section.subtitle ? (
                <p className="section-sub">{section.subtitle}</p>
              ) : null}
            </div>

            <ul className="card-list">
              {section.items.map((item, idx) => {
                const options = buildMimicOptions(item.referenceResponse, item.id);
                return (
                  <li key={item.id} className="card">
                    <div className="card-top">
                      <span className="item-index">{idx + 1}</span>
                      <p className="item-prompt">{item.prompt}</p>
                    </div>
                    <fieldset className="choices">
                      <legend className="sr-only">Response for {item.prompt}</legend>
                      {options.map((opt) => (
                        <label
                          key={opt.key}
                          className={`choice ${answers[item.id] === opt.key ? "selected" : ""}`}
                        >
                          <input
                            type="radio"
                            name={item.id}
                            value={opt.key}
                            checked={answers[item.id] === opt.key}
                            onChange={() => setChoice(item.id, opt.key)}
                          />
                          <span className="choice-ui" aria-hidden="true" />
                          <span className="choice-text">{opt.label}</span>
                        </label>
                      ))}
                    </fieldset>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </main>

      <footer className="toolbar">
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
    </div>
  );
}
