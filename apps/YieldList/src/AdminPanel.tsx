import { useCallback, useEffect, useMemo, useState } from "react";
import { YIELDLIST_ADMIN_PIN } from "./adminConfig";
import {
  clearAdminLocalData,
  loadCompletions,
  loadRosterList,
  type CompletionRecord,
  type RosterEntry,
} from "./adminStorage";

const ADMIN_SESS_UNTIL = "yieldlist-admin-until";

function isAdminSessionValid(): boolean {
  const v = sessionStorage.getItem(ADMIN_SESS_UNTIL);
  if (!v) return false;
  const t = parseInt(v, 10);
  return Number.isFinite(t) && Date.now() < t;
}

function grantAdminSession(): void {
  sessionStorage.setItem(ADMIN_SESS_UNTIL, String(Date.now() + 8 * 3600 * 1000));
}

function revokeAdminSession(): void {
  sessionStorage.removeItem(ADMIN_SESS_UNTIL);
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

type Props = {
  open: boolean;
  onClose: () => void;
};

export function AdminPanel({ open, onClose }: Props) {
  const [authed, setAuthed] = useState(() => isAdminSessionValid());
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [completions, setCompletions] = useState<CompletionRecord[]>([]);

  const refresh = useCallback(() => {
    setRoster(loadRosterList());
    setCompletions(loadCompletions());
  }, []);

  useEffect(() => {
    if (!open) return;
    setAuthed(isAdminSessionValid());
    refresh();
    const id = window.setInterval(refresh, 4000);
    return () => window.clearInterval(id);
  }, [open, refresh]);

  const inProgress = useMemo(
    () => roster.filter((r) => r.status === "in_progress"),
    [roster]
  );

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (pin === YIELDLIST_ADMIN_PIN) {
      setPinError(null);
      grantAdminSession();
      setAuthed(true);
      setPin("");
      refresh();
    } else {
      setPinError("Incorrect PIN.");
    }
  };

  const handleLogout = () => {
    revokeAdminSession();
    setAuthed(false);
    setPin("");
  };

  const handleClearData = () => {
    if (
      !window.confirm(
        "Remove all roster and completion history stored in this browser? Learner quiz data (answers) is not deleted."
      )
    ) {
      return;
    }
    clearAdminLocalData();
    refresh();
  };

  if (!open) return null;

  return (
    <div
      className="admin-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
    >
      <button type="button" className="admin-overlay-dismiss" aria-label="Close" onClick={onClose}>
        ×
      </button>
      <div className="admin-panel">
        <div className="admin-panel-head">
          <h2 id="admin-panel-title" className="admin-panel-title">
            Admin
          </h2>
          <p className="admin-panel-lead">
            Roster and completions are stored in <strong>this browser only</strong>. Each device keeps its
            own list; there is no server sync unless you add one later.
          </p>
        </div>

        {!authed ? (
          <form className="admin-login-form" onSubmit={handleLogin}>
            <label className="admin-login-label">
              <span>PIN</span>
              <input
                type="password"
                className="admin-login-input"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                autoComplete="current-password"
                placeholder="Enter admin PIN"
              />
            </label>
            {pinError ? <p className="admin-login-error">{pinError}</p> : null}
            <button type="submit" className="btn primary admin-login-submit">
              Sign in
            </button>
          </form>
        ) : (
          <>
            <div className="admin-toolbar">
              <button type="button" className="btn secondary" onClick={refresh}>
                Refresh
              </button>
              <button type="button" className="btn secondary" onClick={handleLogout}>
                Sign out
              </button>
              <button type="button" className="btn secondary admin-danger" onClick={handleClearData}>
                Clear roster history
              </button>
            </div>

            <section className="admin-section" aria-labelledby="admin-in-progress-heading">
              <h3 id="admin-in-progress-heading" className="admin-section-title">
                In progress ({inProgress.length})
              </h3>
              {inProgress.length === 0 ? (
                <p className="admin-empty">No active learners recorded on this device.</p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Progress</th>
                        <th>Score</th>
                        <th>Last active</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inProgress.map((r) => (
                        <tr key={r.email}>
                          <td>{r.name}</td>
                          <td className="admin-cell-muted">{r.email}</td>
                          <td>
                            {r.percentProgress}%
                            <span className="admin-sub">
                              {" "}
                              (Q{r.step + 1}/{r.totalQuestions})
                            </span>
                          </td>
                          <td>
                            {r.correctCount}/{r.answeredCount}
                            <span className="admin-sub"> ans</span>
                          </td>
                          <td className="admin-cell-muted">{formatTime(r.lastActiveAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="admin-section" aria-labelledby="admin-completed-heading">
              <h3 id="admin-completed-heading" className="admin-section-title">
                Completed ({completions.length})
              </h3>
              {completions.length === 0 ? (
                <p className="admin-empty">No completion records yet. Finishing the module creates an entry.</p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Completed</th>
                        <th>Name</th>
                        <th>Email</th>
                        <th>Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {completions.map((c, i) => (
                        <tr key={`${c.email}-${c.completedAt}-${i}`}>
                          <td className="admin-cell-muted">{formatTime(c.completedAt)}</td>
                          <td>{c.name}</td>
                          <td className="admin-cell-muted">{c.email}</td>
                          <td>
                            {c.correctCount}/{c.answered}
                            <span className="admin-sub"> ({c.totalQuestions} Q)</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
