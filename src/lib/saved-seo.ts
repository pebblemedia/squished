import { api, authClient } from "@/lib/auth-client";
import { imageMetaSchema } from "./seo-fields";
import type { QueueItem } from "./files";

interface SavedRow { id: string; original_name: string; custom_name: string | null; metadata: unknown; revision: number; updated_at: string }

export async function listSavedSeo() {
  try { return await api<SavedRow[]>("/api/photo-seo"); }
  catch { throw new Error("Couldn't load saved SEO details. Please try again."); }
}

export async function getSavedSeo(id: string) {
  let data: SavedRow;
  try { data = await api<SavedRow>(`/api/photo-seo/${encodeURIComponent(id)}`); }
  catch (e) { throw new Error((e as { status?: number }).status === 404 ? "Saved details are not available to this account." : "Couldn't load saved SEO details. Please try again."); }
  return { ...data, meta: imageMetaSchema.parse(data.metadata) };
}

export async function saveSeoForClaude(item: QueueItem) {
  const { data } = await authClient.getSession();
  const user = data?.user;
  if (!user) throw new Error("Sign in before saving SEO details for Claude.");
  const sameOwner = item.savedSeoOwner === user.id;
  const values = { custom_name: item.customName ?? null, metadata: { ...imageMetaSchema.parse(item.meta ?? {}) } };
  try {
    const row = sameOwner && item.savedSeoId && item.savedSeoRevision !== undefined
      ? await api<SavedRow>(`/api/photo-seo/${item.savedSeoId}`, { method: "PATCH", json: { ...values, revision: item.savedSeoRevision } })
      : await api<SavedRow>("/api/photo-seo", { method: "POST", json: { ...values, id: crypto.randomUUID(), original_name: item.name } });
    return { id: row.id, revision: row.revision, owner: user.id };
  } catch (e) {
    if ((e as { status?: number }).status === 409) throw new Error("Claude changed these details. Load the latest version before saving.");
    throw new Error("Couldn't save SEO details. Please try again.");
  }
}
