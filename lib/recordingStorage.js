// Thin storage layer for recordings. Today it talks to Supabase Storage; to move to Cloudflare R2 /
// Backblaze B2 later, only this file changes (same four functions), not the API routes or the app.
import { RECORDING_BUCKET } from "./recordingConfig";

export function recordingStorage(supabase) {
  const bucket = () => supabase.storage.from(RECORDING_BUCKET);

  return {
    provider: "supabase",

    /** One-time URL the phone PUTs the audio file to. */
    async createUploadUrl(path) {
      const { data, error } = await bucket().createSignedUploadUrl(path, { upsert: true });
      if (error || !data?.signedUrl) {
        return { error: error?.message || "Could not prepare upload." };
      }
      return { url: data.signedUrl };
    },

    async exists(path) {
      const i = path.lastIndexOf("/");
      const { data } = await bucket().list(path.slice(0, i), { search: path.slice(i + 1), limit: 1 });
      return Boolean(data?.length);
    },

    /** Returns Map(path -> playable URL). Batched so a list of 200 calls is one request. */
    async createPlaybackUrls(paths, ttlSeconds = 6 * 3600) {
      const out = new Map();
      const list = Array.from(new Set((paths || []).filter(Boolean)));
      if (!list.length) return out;
      const { data } = await bucket().createSignedUrls(list, ttlSeconds);
      for (const row of data || []) {
        if (row?.path && row?.signedUrl) out.set(row.path, row.signedUrl);
      }
      return out;
    },

    async remove(paths) {
      const list = (paths || []).filter(Boolean);
      if (!list.length) return { ok: true };
      const { error } = await bucket().remove(list);
      return error ? { error: error.message } : { ok: true };
    },
  };
}
