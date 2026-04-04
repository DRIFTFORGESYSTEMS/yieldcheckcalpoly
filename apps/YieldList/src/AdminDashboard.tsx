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
  onClose: () => void;
};

export function AdminDashboard({ onClose }: Props) {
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
    setAuthed(isAdminSessionValid());
    refresh();
    const id = window.setInterval(refresh, 4000);
    return () => window.clearInterval(id);
  }, [refresh]);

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

  return (
    <div className="admin-dashboard" role="application" aria-label="Administration">
      <header className="admin-dashboard-header">
        <div className="admin-dashboard-header-inner">
          <h1 className="admin-dashboard-brand">Administration</h1>
          <button type="button" className="btn admin-dashboard-back-btn admin-dash-btn" onClick={onClose}>
            Back to training
          </button>
        </div>
      </header>

      <div className="admin-dashboard-body">
        {!authed ? (
          <div className="admin-dashboard-center">
            <p className="admin-dashboard-tagline">Sign in to view learner activity on this device</p>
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
              <button type="submit" className="btn primary admin-dash-btn">
                Sign in
              </button>
            </form>
          </div>
        ) : (
          <div className="admin-dashboard-center admin-dashboard-center-wide">
            <p className="admin-dashboard-lead">
              Roster and completions are stored on <strong>this browser only</strong>. Other devices keep
              separate lists unless you add a server later.
            </p>

            <div className="admin-dash-actions">
              <button type="button" className="btn secondary admin-dash-btn" onClick={refresh}>
                Refresh data
              </button>
              <button type="button" className="btn secondary admin-dash-btn" onClick={handleLogout}>
                Sign out
              </button>
              <button type="button" className="btn secondary admin-dash-btn admin-danger" onClick={handleClearData}>
                Clear roster history
              </button>
            </div>

            <section className="admin-section" aria-labelledby="admin-in-progress-heading">
              <h2 id="admin-in-progress-heading" className="admin-section-title">
                In progress ({inProgress.length})
              </h2>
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
                        <th>Responses</th>
                        <th>Last active</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inProgress.map((r) => (
                        <tr key={r.email}>
                          <td>{r.name}</td>
                          <td>{r.email}</td>
                          <td>
                            {r.percentProgress}%
                            <span className="admin-sub">
                              <br />
                              Question {r.step + 1} of {r.totalQuestions}
                            </span>
                          </td>
                          <td>
                            {r.answeredCount} of {r.totalQuestions}
                          </td>
                          <td>{formatTime(r.lastActiveAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="admin-section" aria-labelledby="admin-completed-heading">
              <h2 id="admin-completed-heading" className="admin-section-title">
                Completed ({completions.length})
              </h2>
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
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {completions.map((c, i) => (
                        <tr key={`${c.email}-${c.completedAt}-${i}`}>
                          <td>{formatTime(c.completedAt)}</td>
                          <td>{c.name}</td>
                          <td>{c.email}</td>
                          <td>Module finished</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
