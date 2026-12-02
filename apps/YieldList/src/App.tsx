import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AdminDashboard } from "./AdminDashboard";
import { adminEnabled } from "./adminConfig";
import { appendCompletion, upsertRosterFromSession } from "./adminStorage";
import { AUDIT_META, SECTIONS, allItemIds } from "./auditData";
import {
  buildMimicOptions,
  type AnswerKey,
  isCorrectSelection,
} from "./optionBuilder";
import { formatAnswerDisplay } from "./displayText";
import { extractDocRefsForItem, RichDocText, type DocNavTarget } from "./docLinks";
import { ReferencePanel } from "./ReferencePanel";
import type { ReferenceBundle } from "./referenceSources";

const STORAGE_KEY = "yieldlist-module1-spadra-2026-v6";

export type LearnerProfile = {
  name: string;
  email: string;
  phone: string;
};

type Persisted = {
  profile: LearnerProfile | null;
  answers: Record<string, AnswerKey>;
  step: number;
};

function isProfile(p: unknown): p is LearnerProfile {
  if (!p || typeof p !== "object") return false;
  const o = p as Record<string, unknown>;
  return (
    typeof o.name === "string" &&
    typeof o.email === "string" &&
    typeof o.phone === "string" &&
    o.name.trim().length > 0 &&
    o.email.trim().length > 0 &&
    o.phone.trim().length > 0
  );
}

function loadState(): Persisted {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { profile: null, answers: {}, step: 0 };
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
    const profile = isProfile(p.profile) ? (p.profile as LearnerProfile) : null;
    return { profile, answers, step };
  } catch {
    return { profile: null, answers: {}, step: 0 };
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

  const [{ profile, answers, step }, setPersisted] = useState<Persisted>(() => loadState());

  useEffect(() => {
    const serial: Persisted = {
      profile,
      answers,
      step: Math.min(step, Math.max(0, flatItems.length - 1)),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(serial));
  }, [profile, answers, step, flatItems.length]);

  const safeStep = Math.min(step, Math.max(0, flatItems.length - 1));
  const item = flatItems[safeStep];
  const total = flatItems.length;

  const setChoice = useCallback((id: string, c: AnswerKey) => {
    setPersisted((prev) => ({ ...prev, answers: { ...prev.answers, [id]: c } }));
  }, []);

  const clearAll = useCallback(() => {
    setPersisted({ profile: null, answers: {}, step: 0 });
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
      learner: profile,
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
    a.download = "module1-audit-spadra-2026.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }, [answers, correctCount, answered, safeStep, profile]);

  const [refOpen, setRefOpen] = useState(false);
  const [refBundle, setRefBundle] = useState<ReferenceBundle>("fsms");
  const [refScrollId, setRefScrollId] = useState<string | null>(null);
  const [refJumpGen, setRefJumpGen] = useState(0);
  const [adminOpen, setAdminOpen] = useState(false);
  const completionLoggedRef = useRef(false);
  const wizardMainRef = useRef<HTMLElement>(null);

  const openRef = useCallback((bundle: ReferenceBundle, anchor: string) => {
    setRefBundle(bundle);
    setRefScrollId(anchor);
    setRefOpen(true);
    setRefJumpGen((g) => g + 1);
  }, []);

  const onOpenRefTarget = useCallback(
    (t: DocNavTarget) => openRef(t.bundle, t.anchor),
    [openRef]
  );

  const options = useMemo(() => {
    if (!item) return [];
    return buildMimicOptions(item.referenceResponse, item.id);
  }, [item]);

  const docRefsForItem = useMemo(() => {
    if (!item) return [];
    return extractDocRefsForItem(
      item.prompt,
      item.referenceResponse,
      item.sectionTitle,
      item.sectionSubtitle,
      item.id
    );
  }, [item]);

  const chosen = item ? answers[item.id] : undefined;
  const gotItRight = chosen != null && isCorrectSelection(chosen);
  const displayOptions = useMemo(
    () =>
      options.map((o) => ({
        ...o,
        displayLabel: formatAnswerDisplay(o.label),
      })),
    [options]
  );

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
    completionLoggedRef.current = false;
    wizardMainRef.current?.scrollTo({ top: 0 });
  }, [safeStep]);

  useEffect(() => {
    if (!profile) return;
    const t = window.setTimeout(() => {
      upsertRosterFromSession({
        profile,
        step: safeStep,
        totalQuestions: total,
        answers,
        moduleComplete,
      });
    }, 350);
    return () => window.clearTimeout(t);
  }, [profile, safeStep, total, answers, moduleComplete]);

  useEffect(() => {
    if (!moduleComplete || !isLast || !profile) return;
    if (completionLoggedRef.current) return;
    completionLoggedRef.current = true;
    appendCompletion({
      completedAt: new Date().toISOString(),
      name: profile.name,
      email: profile.email,
      phone: profile.phone,
      correctCount,
      answered,
      totalQuestions: total,
    });
    upsertRosterFromSession({
      profile,
      step: safeStep,
      totalQuestions: total,
      answers,
      moduleComplete: true,
    });
  }, [
    moduleComplete,
    isLast,
    profile,
    correctCount,
    answered,
    total,
    safeStep,
    answers,
  ]);

  const handleConfirmNext = useCallback(() => {
    if (isLast) {
      setModuleComplete(true);
      return;
    }
    goNext();
  }, [isLast, goNext]);

  const [profileDraft, setProfileDraft] = useState({
    name: "",
    email: "",
    phone: "",
  });
  const [profileError, setProfileError] = useState<string | null>(null);

  const saveProfile = useCallback(() => {
    const name = profileDraft.name.trim();
    const email = profileDraft.email.trim();
    const phone = profileDraft.phone.trim();
    if (!name || !email || !phone) {
      setProfileError("Please fill in name, email, and phone.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setProfileError("Please enter a valid email address.");
      return;
    }
    setProfileError(null);
    setPersisted((prev) => ({
      ...prev,
      profile: { name, email, phone },
      step: 0,
    }));
  }, [profileDraft]);

  const inQuiz = profile != null;

  if (adminEnabled && adminOpen) {
    return (
      <div className="app app--admin-shell">
        <AdminDashboard onClose={() => setAdminOpen(false)} />
      </div>
    );
  }

  return (
    <div className={`app${!inQuiz && !adminOpen ? " app--profile-pad" : ""}`}>
      {adminEnabled && !inQuiz ? (
        <button
          type="button"
          className="app-admin-entry"
          onClick={() => setAdminOpen(true)}
        >
          Admin
        </button>
      ) : null}

      {!inQuiz ? (
        <main className="main profile-main">
          <div className="profile-card">
            <div className="profile-brand">
              <img
                src="/cpp-logo.png"
                alt="Cal Poly Pomona"
                className="profile-brand-logo"
              />
              <span className="profile-brand-ranch">Cal Poly Pomona Farm - Spadra Ranch</span>
            </div>
            <p className="eyebrow profile-eyebrow">Before you begin</p>
            <h1 className="profile-title">Your details</h1>
            <p className="profile-lead">
              Enter your name, email, and phone. This is stored on this device only and included if
              you export your results.
            </p>
            <form
              className="profile-form"
              onSubmit={(e) => {
                e.preventDefault();
                saveProfile();
              }}
            >
              <label className="profile-field">
                <span className="profile-label">Full name</span>
                <input
                  className="profile-input"
                  type="text"
                  name="name"
                  autoComplete="name"
                  value={profileDraft.name}
                  onChange={(e) => setProfileDraft((d) => ({ ...d, name: e.target.value }))}
                />
              </label>
              <label className="profile-field">
                <span className="profile-label">Email</span>
                <input
                  className="profile-input"
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={profileDraft.email}
                  onChange={(e) => setProfileDraft((d) => ({ ...d, email: e.target.value }))}
                />
              </label>
              <label className="profile-field">
                <span className="profile-label">Phone</span>
                <input
                  className="profile-input"
                  type="tel"
                  name="phone"
                  autoComplete="tel"
                  value={profileDraft.phone}
                  onChange={(e) => setProfileDraft((d) => ({ ...d, phone: e.target.value }))}
                />
              </label>
              {profileError ? <p className="profile-error">{profileError}</p> : null}
              <div className="profile-actions">
                <button type="submit" className="btn confirm-next profile-submit">
                  Continue to module
                </button>
                <button
                  type="button"
                  className="btn secondary profile-test-btn"
                  onClick={() => {
                    setProfileError(null);
                    setProfileDraft({
                      name: "Test Tester",
                      email: "tester@example.com",
                      phone: "555-0199",
                    });
                  }}
                >
                  Fill test details
                </button>
              </div>
            </form>
          </div>
        </main>
      ) : null}

      {inQuiz ? (
      <header className="hero">
        <div className="hero-inner">
          <div className="hero-top-row">
            <div className="hero-top-main">
              <div className="hero-brand-row">
                <img
                  src="/cpp-seal.webp"
                  alt="Cal Poly Pomona Seal"
                  className="hero-seal"
                />
                <div className="hero-brand-text">
                  <p className="eyebrow">Cal Poly Pomona Farm - Spadra Ranch</p>
                  <h1 className="hero-title">{AUDIT_META.title}</h1>
                </div>
              </div>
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
              {adminEnabled ? (
                <button
                  type="button"
                  className="btn secondary hero-ref-btn hero-admin-btn"
                  onClick={() => setAdminOpen(true)}
                >
                  Admin
                </button>
              ) : null}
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
        </div>
      </header>
      ) : null}

      {inQuiz ? (
      <main ref={wizardMainRef} className="main wizard-main">

        {item ? (
          <div className="wizard-card">
            <div className="wizard-card-top">
              <div className="wizard-meta">
                <span className="wizard-section-pill">{item.sectionTitle}</span>
                {item.sectionSubtitle ? (
                  <span className="wizard-section-sub">{item.sectionSubtitle}</span>
                ) : null}
              </div>
              <div className="wizard-prompt">
                <RichDocText text={item.prompt} onOpenRef={onOpenRefTarget} />
              </div>
              <div className="wizard-doc-refs" role="navigation" aria-label="Related documents">
                <p className="wizard-doc-refs-heading">Open in reference</p>
                <ul className="wizard-doc-ref-list">
                  {docRefsForItem.map((r) => (
                    <li key={`${r.bundle}-${r.anchor}`}>
                      <button
                        type="button"
                        className="wizard-doc-ref-chip"
                        onClick={() => openRef(r.bundle, r.anchor)}
                      >
                        <span className="wizard-doc-ref-chip-label">{r.label}</span>
                        <span className="wizard-doc-ref-chip-hint">view</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div
              className="wizard-choices"
              role="group"
              aria-label="Answer choices"
              data-verdict-shown={chosen != null ? "true" : undefined}
            >
              {displayOptions.map((opt) => {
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
                      <RichDocText
                        text={opt.displayLabel}
                        onOpenRef={onOpenRefTarget}
                        linksAsSpan
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="wizard-post">
              {moduleComplete && isLast ? (
                <div className="wizard-complete" role="status">
                  <p className="wizard-complete-title">You&apos;ve reached the end of this module.</p>
                  <p className="wizard-complete-sub">
                    Use <strong>Export JSON</strong> or <strong>Print / PDF</strong> below if you need a record.
                  </p>
                </div>
              ) : (
                <>
                  {chosen != null ? (
                    <div
                      className={`verdict-banner ${gotItRight ? "verdict-banner-ok" : "verdict-banner-bad"}`}
                      role="status"
                      aria-live="polite"
                    >
                      {gotItRight ? (
                        <p className="verdict-banner-text">Correct — that matches the audit file.</p>
                      ) : (
                        <div className="verdict-banner-text verdict-banner-rich">
                          <strong>Correct answer:</strong>{" "}
                          <RichDocText
                            text={formatAnswerDisplay(item.referenceResponse.trim())}
                            onOpenRef={onOpenRefTarget}
                          />
                        </div>
                      )}
                    </div>
                  ) : null}

                  <div className="confirm-block">
                    <button
                      type="button"
                      className="btn confirm-next"
                      disabled={chosen == null}
                      onClick={handleConfirmNext}
                    >
                      {isLast ? "Confirm and finish" : "Confirm and next"}
                    </button>
                    <p className="confirm-ack">
                      {chosen == null
                        ? "Select an answer above, then confirm to continue."
                        : "By continuing, you confirm you have read the feedback above and understand which line matches the audit record for this question."}
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : null}
      </main>
      ) : null}

      {inQuiz ? (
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
      ) : null}

      <ReferencePanel
        open={refOpen}
        bundle={refBundle}
        scrollToId={refScrollId}
        scrollGeneration={refJumpGen}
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
