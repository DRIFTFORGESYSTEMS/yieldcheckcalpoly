export type AdminAccountId = "spencer" | "kathleen";

export type AdminAccount = {
  id: AdminAccountId;
  username: string;
  displayName: string;
  role: string;
  pin: string;
};

function readEnvPin(value: unknown, fallback: string): string {
  if (typeof value === "string" && value.trim().length > 0) {
    return value.trim();
  }
  return fallback;
}

export const ADMIN_ACCOUNTS: AdminAccount[] = [
  {
    id: "spencer",
    username: "spencer",
    displayName: "Spencer Bray",
    role: "Food Safety Consultant",
    pin: readEnvPin(import.meta.env.VITE_YIELDLIST_SPENCER_PIN, "2026"),
  },
  {
    id: "kathleen",
    username: "kathleen",
    displayName: "Kathleen Blakistone",
    role: "Operations Supervisor",
    pin: readEnvPin(import.meta.env.VITE_YIELDLIST_KATHLEEN_PIN, "2026"),
  },
];

export function authenticateAdmin(accountId: AdminAccountId, passcode: string): AdminAccount | null {
  const account = ADMIN_ACCOUNTS.find((entry) => entry.id === accountId);
  if (!account) return null;
  if (passcode.trim() !== account.pin) return null;
  return account;
}

export const adminEnabled = true;
