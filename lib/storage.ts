// Single place that turns an asset into a URL. Safe to import from client and server code.
// Public assets come from lib/assets.manifest.json. Private files: see signedAssetUrl().
import manifest from "./assets.manifest.json";

export type AssetRef = { bucket: string; path: string };
export type AssetKey = keyof typeof manifest;

const BASE = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
// Set NEXT_PUBLIC_ASSETS_LOCAL=1 to serve the copies you still have in public/ (offline dev).
const USE_LOCAL = process.env.NEXT_PUBLIC_ASSETS_LOCAL === "1";

export function publicUrl({ bucket, path }: AssetRef, downloadAs?: string): string {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const query = downloadAs ? `?download=${encodeURIComponent(downloadAs)}` : "";
  return `${BASE}/storage/v1/object/public/${bucket}/${encoded}${query}`;
}

export function assetUrl(key: AssetKey): string {
  const asset = manifest[key] as AssetRef & { private: boolean; local?: string };
  if (asset.private) throw new Error(`${key} is private: use signedAssetUrl() on the server`);
  if ((USE_LOCAL || !BASE) && asset.local) return asset.local;
  return publicUrl(asset);
}

// SERVER ONLY. Pass the service-role client, and call this only AFTER you have checked
// that the signed-in user is allowed to read this file.
export async function signedAssetUrl(client: any, { bucket, path }: AssetRef, expiresInSeconds = 60): Promise<string> {
  const { data, error } = await client.storage.from(bucket).createSignedUrl(path, expiresInSeconds);
  if (error) throw error;
  return data.signedUrl;
}
