import { imageMetaSchema } from "../src/lib/seo-fields";

/** Every query here is scoped to one user id: this is what row-level security did on Supabase. */

export interface PhotoSeoRow {
  id: string; original_name: string; custom_name: string | null; metadata: unknown; revision: number; updated_at: string;
}
const PHOTO_COLUMNS = "id, original_name, custom_name, metadata, revision, updated_at";
const parseRow = (row: Record<string, unknown> | null): PhotoSeoRow | null => row && {
  ...(row as unknown as PhotoSeoRow),
  metadata: JSON.parse(String(row.metadata ?? "{}")),
};
export const now = () => new Date().toISOString();

export async function listPhotoSeo(db: D1Database, userId: string, offset = 0, limit = 100) {
  const { results } = await db.prepare(`SELECT ${PHOTO_COLUMNS} FROM photo_seo WHERE user_id = ? ORDER BY updated_at DESC, id LIMIT ? OFFSET ?`)
    .bind(userId, limit, offset).all();
  return results.map((row) => parseRow(row)!);
}

export async function getPhotoSeo(db: D1Database, userId: string, id: string) {
  return parseRow(await db.prepare(`SELECT ${PHOTO_COLUMNS} FROM photo_seo WHERE user_id = ? AND id = ?`).bind(userId, id).first());
}

export async function insertPhotoSeo(db: D1Database, userId: string, v: { id: string; originalName: string; customName: string | null; metadata: unknown }) {
  const meta = imageMetaSchema.parse(v.metadata);
  const t = now();
  return parseRow(await db.prepare(`INSERT INTO photo_seo (id, user_id, original_name, custom_name, metadata, revision, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 1, ?, ?) ON CONFLICT (id) DO NOTHING RETURNING ${PHOTO_COLUMNS}`)
    .bind(v.id, userId, v.originalName.slice(0, 255), v.customName, JSON.stringify(meta), t, t).first());
}

/** Revision-checked update: returns null when the row changed since `revision` (or isn't the user's). */
export async function updatePhotoSeoRow(db: D1Database, userId: string, id: string, revision: number, v: { customName?: string | null; metadata: unknown }) {
  const meta = imageMetaSchema.parse(v.metadata);
  const setName = v.customName !== undefined;
  const sql = `UPDATE photo_seo SET metadata = ?, ${setName ? "custom_name = ?, " : ""}revision = revision + 1, updated_at = ?
    WHERE user_id = ? AND id = ? AND revision = ? RETURNING ${PHOTO_COLUMNS}`;
  const args = [JSON.stringify(meta), ...(setName ? [v.customName ?? null] : []), now(), userId, id, revision];
  return parseRow(await db.prepare(sql).bind(...args).first());
}

export const SYNC_TABLES = {
  recipes: { table: "saved_recipes", maxName: 80, maxBytes: 16384 },
  businesses: { table: "business_profiles", maxName: 120, maxBytes: 8192 },
} as const;
export type SyncCollection = keyof typeof SYNC_TABLES;

export async function listSynced(db: D1Database, userId: string, collection: SyncCollection) {
  const { table } = SYNC_TABLES[collection];
  const { results } = await db.prepare(`SELECT id, name, data, updated_at FROM ${table} WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50`).bind(userId).all();
  return results.map((r) => ({ id: String(r.id), name: String(r.name), data: JSON.parse(String(r.data)), updated_at: String(r.updated_at) }));
}

export async function upsertSynced(db: D1Database, userId: string, collection: SyncCollection, id: string, name: string, data: unknown) {
  const { table, maxName, maxBytes } = SYNC_TABLES[collection];
  const json = JSON.stringify(data);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("data must be an object");
  if (json.length >= maxBytes) throw new Error("data is too large");
  if (name.length > maxName || (collection === "recipes" && name.length < 1)) throw new Error("name has the wrong length");
  const t = now();
  // Only the owner can overwrite a row: the WHERE clause stops another user's id from being taken over.
  const row = await db.prepare(`INSERT INTO ${table} (id, user_id, name, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (id) DO UPDATE SET name = excluded.name, data = excluded.data, updated_at = excluded.updated_at
    WHERE ${table}.user_id = excluded.user_id RETURNING id`).bind(id, userId, name, json, t, t).first();
  if (!row) throw new Error("not found");
}

export async function deleteSynced(db: D1Database, userId: string, collection: SyncCollection, id: string) {
  await db.prepare(`DELETE FROM ${SYNC_TABLES[collection].table} WHERE user_id = ? AND id = ?`).bind(userId, id).run();
}
