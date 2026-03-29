import type { Pool } from "pg";

export type NoteRow = {
  id: string;
  tenant_id: string;
  title: string;
  body: string;
  created_at: Date;
  updated_at: Date;
};

/** All access is scoped by tenant_id (§2). */
export async function listNotes(
  pool: Pool,
  tenantId: string,
  limit: number,
): Promise<NoteRow[]> {
  const r = await pool.query(
    `SELECT id, tenant_id, title, body, created_at, updated_at
     FROM notes
     WHERE tenant_id = $1::uuid
     ORDER BY updated_at DESC
     LIMIT $2`,
    [tenantId, limit],
  );
  return r.rows as NoteRow[];
}

export async function getNoteById(
  pool: Pool,
  tenantId: string,
  noteId: string,
): Promise<NoteRow | null> {
  const r = await pool.query(
    `SELECT id, tenant_id, title, body, created_at, updated_at
     FROM notes
     WHERE id = $1::uuid AND tenant_id = $2::uuid`,
    [noteId, tenantId],
  );
  const row = r.rows[0] as NoteRow | undefined;
  return row ?? null;
}

export async function insertNote(
  pool: Pool,
  tenantId: string,
  title: string,
  body: string,
): Promise<NoteRow> {
  const r = await pool.query(
    `INSERT INTO notes (tenant_id, title, body)
     VALUES ($1::uuid, $2, $3)
     RETURNING id, tenant_id, title, body, created_at, updated_at`,
    [tenantId, title, body],
  );
  return r.rows[0] as NoteRow;
}

export async function updateNote(
  pool: Pool,
  tenantId: string,
  noteId: string,
  title: string,
  body: string,
): Promise<NoteRow | null> {
  const r = await pool.query(
    `UPDATE notes SET title = $3, body = $4, updated_at = now()
     WHERE id = $1::uuid AND tenant_id = $2::uuid
     RETURNING id, tenant_id, title, body, created_at, updated_at`,
    [noteId, tenantId, title, body],
  );
  const row = r.rows[0] as NoteRow | undefined;
  return row ?? null;
}

export async function deleteNote(
  pool: Pool,
  tenantId: string,
  noteId: string,
): Promise<boolean> {
  const r = await pool.query(
    `DELETE FROM notes WHERE id = $1::uuid AND tenant_id = $2::uuid`,
    [noteId, tenantId],
  );
  return (r.rowCount ?? 0) > 0;
}
