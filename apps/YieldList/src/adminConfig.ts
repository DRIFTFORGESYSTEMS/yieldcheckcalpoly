/**
 * Admin PIN is public if set via VITE_* (bundled). Use only for low-stakes training;
 * replace with a real server-backed admin when you need confidentiality or multi-device roster.
 */
export const YIELDLIST_ADMIN_PIN =
  (import.meta.env.VITE_YIELDLIST_ADMIN_PIN as string | undefined)?.trim() ??
  (import.meta.env.DEV ? "dev-admin" : "");

export const adminEnabled = YIELDLIST_ADMIN_PIN.length > 0;
