/**
 * Admin PIN is public if set via VITE_* (bundled). Default `0000` for training;
 * set VITE_YIELDLIST_ADMIN_PIN to override. Use server-backed admin when you need real security.
 */
const fromEnv = (import.meta.env.VITE_YIELDLIST_ADMIN_PIN as string | undefined)?.trim();
export const YIELDLIST_ADMIN_PIN = fromEnv && fromEnv.length > 0 ? fromEnv : "0000";

export const adminEnabled = true;
