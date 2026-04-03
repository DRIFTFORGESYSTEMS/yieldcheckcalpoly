import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AUDIT_META,
  CHOICE_LABELS,
  SECTIONS,
  type ChecklistChoice,
  allItemIds,
} from "./auditData";

const STORAGE_KEY = "yieldlist-module1-coachella-2026";

function loadState(): Record<string, ChecklistChoice | undefined> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as Record<string, string>;
    const out: Record<string, ChecklistChoice | undefined> = {};
    for (const id of allItemIds()) {
      const v = p[id];
      if (v === "yes" || v === "partial" || v === "no" || v === "na") out[id] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export default function App() {
  const [answers, setAnswers] = useState<Record<string, ChecklistChoice | undefined>>(
    () => loadState()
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

  const setChoice = useCallback((id: string, c: ChecklistChoice) => {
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
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "module1-audit-coachella-2026.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }, [answers]);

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
        </div>
      </header>

      <main className="main">
        <p className="disclaimer">
          Requirement text in the original Word file is mostly embedded as images; prompts below
          are written to match the{" "}
          <strong>filled responses</strong> extracted from that document. Use{" "}
          <em>Reference (Mar 2026)</em> to compare with the completed audit.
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
              {section.items.map((item, idx) => (
                <li key={item.id} className="card">
                  <div className="card-top">
                    <span className="item-index">{idx + 1}</span>
                    <p className="item-prompt">{item.prompt}</p>
                  </div>
                  <details className="reference">
                    <summary>Reference (Mar 2026)</summary>
                    <p>{item.referenceResponse}</p>
                  </details>
                  <fieldset className="choices">
                    <legend className="sr-only">Response for {item.prompt}</legend>
                    {(Object.keys(CHOICE_LABELS) as ChecklistChoice[]).map((c) => (
                      <label key={c} className={`choice ${answers[item.id] === c ? "selected" : ""}`}>
                        <input
                          type="radio"
                          name={item.id}
                          value={c}
                          checked={answers[item.id] === c}
                          onChange={() => setChoice(item.id, c)}
                        />
                        <span className="choice-ui" aria-hidden="true" />
                        <span className="choice-text">{CHOICE_LABELS[c]}</span>
                      </label>
                    ))}
                  </fieldset>
                </li>
              ))}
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
