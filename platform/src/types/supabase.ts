export type UUID = string;

export interface PlatformUserRow {
  id: UUID;
  email: string;
  role: string;
  organization_id: UUID | null;
}

export interface PlatformAdminGateRow {
  role: string;
  organization_id: UUID | null;
}

export interface AuditLogsRow {
  id: UUID;
  organization_id: UUID;
  user_id: UUID | null;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export function isPlatformAdminRole(role: string | null | undefined): boolean {
  const r = role?.trim().toLowerCase();
  return r === 'admin' || r === 'owner';
}