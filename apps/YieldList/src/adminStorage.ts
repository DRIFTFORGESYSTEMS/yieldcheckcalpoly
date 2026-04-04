import { allItemIds } from "./auditData";
import type { AnswerKey } from "./optionBuilder";
import { isCorrectSelection } from "./optionBuilder";

export const ROSTER_KEY = "yieldlist-roster-v1";
export const COMPLETIONS_KEY = "yieldlist-completions-v1";

export type RosterEntry = {
  email: string;
  name: string;
  phone: string;
  step: number;
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  /** Questions reached: step is 0-based index of current question */
  percentProgress: number;
  lastActiveAt: string;
  status: "in_progress" | "completed";
};

export type CompletionRecord = {
  completedAt: string;
  name: string;
  email: string;
  phone: string;
  correctCount: number;
  answered: number;
  totalQuestions: number;
};

export type LearnerProfileBrief = {
  name: string;
  email: string;
  phone: string;
};

function rosterMapFromStorage(): Record<string, RosterEntry> {
  try {
    const raw = localStorage.getItem(ROSTER_KEY);
    if (!raw) return {};
    const p = JSON.parse(raw) as unknown;
    if (!p || typeof p !== "object") return {};
    return p as Record<string, RosterEntry>;
  } catch {
    return {};
  }
}

function rosterKey(email: string): string {
  return email.trim().toLowerCase();
}

export function loadRosterList(): RosterEntry[] {
  const m = rosterMapFromStorage();
  return Object.values(m).sort(
    (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime()
  );
}

export function loadCompletions(): CompletionRecord[] {
  try {
    const raw = localStorage.getItem(COMPLETIONS_KEY);
    if (!raw) return [];
    const p = JSON.parse(raw) as unknown;
    if (!Array.isArray(p)) return [];
    return p.filter(
      (row) =>
        row &&
        typeof row === "object" &&
        typeof (row as CompletionRecord).email === "string" &&
        typeof (row as CompletionRecord).completedAt === "string"
    ) as CompletionRecord[];
  } catch {
    return [];
  }
}

export function upsertRosterFromSession(params: {
  profile: LearnerProfileBrief;
  step: number;
  totalQuestions: number;
  answers: Record<string, AnswerKey>;
  moduleComplete: boolean;
}): void {
  const { profile, step, totalQuestions, answers, moduleComplete } = params;
  const key = rosterKey(profile.email);
  const ids = allItemIds();
  const answeredCount = ids.filter((id) => answers[id] != null).length;
  const correctCount = ids.filter((id) => {
    const a = answers[id];
    return a != null && isCorrectSelection(a);
  }).length;
  const reached = Math.min(step + 1, totalQuestions);
  const percentProgress =
    totalQuestions > 0 ? Math.round((reached / totalQuestions) * 100) : 0;

  const entry: RosterEntry = {
    email: profile.email.trim(),
    name: profile.name.trim(),
    phone: profile.phone.trim(),
    step,
    totalQuestions,
    answeredCount,
    correctCount,
    percentProgress,
    lastActiveAt: new Date().toISOString(),
    status: moduleComplete ? "completed" : "in_progress",
  };

  const m = rosterMapFromStorage();
  m[key] = entry;
  try {
    localStorage.setItem(ROSTER_KEY, JSON.stringify(m));
  } catch {
    /* quota */
  }
}

export function appendCompletion(record: CompletionRecord): void {
  const prev = loadCompletions();
  const next = [record, ...prev].slice(0, 500);
  try {
    localStorage.setItem(COMPLETIONS_KEY, JSON.stringify(next));
  } catch {
    /* quota */
  }
}

export function clearAdminLocalData(): void {
  localStorage.removeItem(ROSTER_KEY);
  localStorage.removeItem(COMPLETIONS_KEY);
}
