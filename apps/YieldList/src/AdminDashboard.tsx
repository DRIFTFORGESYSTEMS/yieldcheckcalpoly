import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ADMIN_ACCOUNTS,
  authenticateAdmin,
  type AdminAccount,
  type AdminAccountId,
} from "./adminConfig";
import {
  clearAdminLocalData,
  loadCompletions,
  loadRosterList,
  type CompletionRecord,
  type RosterEntry,
} from "./adminStorage";

const ADMIN_SESSION_KEY = "yieldlist-admin-session-v2";

type AdminSession = {
  accountId: AdminAccountId;
  displayName: string;
  role: string;
  expiresAt: number;
};

function readAdminSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AdminSession>;
    if (
      !parsed ||
      (parsed.accountId !== "spencer" && parsed.accountId !== "kathleen") ||
      typeof parsed.displayName !== "string" ||
      typeof parsed.role !== "string" ||
      typeof parsed.expiresAt !== "number" ||
      !Number.isFinite(parsed.expiresAt) ||
      Date.now() >= parsed.expiresAt
    ) {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      return null;
    }
    return parsed as AdminSession;
  } catch {
    return null;
  }
}

function grantAdminSession(account: AdminAccount): AdminSession {
  const session: AdminSession = {
    accountId: account.id,
    displayName: account.displayName,
    role: account.role,
    expiresAt: Date.now() + 8 * 3600 * 1000,
  };
  sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(session));
  return session;
}

function revokeAdminSession(): void {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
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
  const [session, setSession] = useState<AdminSession | null>(() => readAdminSession());
  const [selectedId, setSelectedId] = useState<AdminAccountId>("spencer");
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [completions, setCompletions] = useState<CompletionRecord[]>([]);

  const selectedAccount = useMemo(
    () => ADMIN_ACCOUNTS.find((a) => a.id === selectedId) ?? ADMIN_ACCOUNTS[0]!,
    [selectedId]
  );

  const refresh = useCallback(() => {
    setRoster(loadRosterList());
    setCompletions(loadCompletions());
  }, []);

  useEffect(() => {
    setSession(readAdminSession());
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
    const matched = authenticateAdmin(selectedId, pin);
    if (matched) {
      setPinError(null);
      setSession(grantAdminSession(matched));
      setPin("");
      refresh();
    } else {
      setPinError(`Incorrect passcode for ${selectedAccount.displayName}.`);
    }
  };

  const handleLogout = () => {
    revokeAdminSession();
    setSession(null);
    setPin("");
    setPinError(null);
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
          <div className="admin-dashboard-brand-wrap">
            <img
              src="/cpp-seal.webp"
              alt="Cal Poly Pomona Seal"
              className="admin-brand-seal"
            />
            <h1 className="admin-dashboard-brand">Administration</h1>
            {session ? (
              <span className="admin-dashboard-user-pill">
                {session.displayName} · {session.role}
              </span>
            ) : null}
          </div>
          <button type="button" className="btn admin-dashboard-back-btn admin-dash-btn" onClick={onClose}>
            Back to training
          </button>
        </div>
      </header>

      <div className="admin-dashboard-body">
        {!session ? (
          <div className="admin-dashboard-center">
            <div className="admin-login-card">
              <img
                src="/cpp-logo.png"
                alt="Cal Poly Pomona"
                className="admin-login-logo"
              />
              <p className="admin-login-eyebrow">Authorized Access</p>
              <h2 className="admin-login-title">Admin Sign In</h2>
              <p className="admin-dashboard-tagline">
                Select your administrator profile and enter your passcode to view learner activity on this device.
              </p>
              <form className="admin-login-form" onSubmit={handleLogin}>
                <div className="admin-account-picker" role="radiogroup" aria-label="Administrator account">
                  {ADMIN_ACCOUNTS.map((account) => {
                    const active = account.id === selectedId;
                    return (
                      <button
                        key={account.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        className={`admin-account-option${active ? " admin-account-option-active" : ""}`}
                        onClick={() => {
                          setSelectedId(account.id);
                          setPinError(null);
                        }}
                      >
                        <span className="admin-account-name">{account.displayName}</span>
                        <span className="admin-account-role">{account.role}</span>
                      </button>
                    );
                  })}
                </div>
                <label className="admin-login-label">
                  <span>Passcode for {selectedAccount.displayName}</span>
                  <input
                    type="password"
                    className="admin-login-input"
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    autoComplete="current-password"
                    placeholder="Enter passcode"
                  />
                </label>
                {pinError ? <p className="admin-login-error">{pinError}</p> : null}
                <button type="submit" className="btn primary admin-login-submit">
                  Sign in as {selectedAccount.displayName}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="admin-dashboard-center admin-dashboard-center-wide">
            <h2 className="admin-welcome-title">{session.displayName}</h2>
            <p className="admin-dashboard-lead">
              Signed in as <strong>{session.displayName}</strong> ({session.role}). Roster and completions are
              stored on <strong>this browser only</strong>. Other devices keep separate lists unless you add a
              server later.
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
