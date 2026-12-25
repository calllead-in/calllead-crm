// Upload heavy files to Supabase Storage.   Run from the repo root, BEFORE deleting them:
//   node --env-file=.env.local scripts/upload-assets.mjs          (add --dry-run to preview)
// Get the marketing sources back later:
//   node --env-file=.env.local scripts/upload-assets.mjs --pull
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const dry = process.argv.includes("--dry-run");
const pull = process.argv.includes("--pull");
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY");
const db = createClient(url, key, { auth: { persistSession: false } });

const BUCKETS = { "media-public": true, "docs-private": false, releases: true }; // name: public?
const MIME = { ".mp4": "video/mp4", ".apk": "application/vnd.android.package-archive", ".wav": "audio/wav", ".png": "image/png" };

const marketing = (dir) =>
  existsSync(dir)
    ? readdirSync(dir).filter((f) => MIME[path.extname(f)]).map((f) => ({
        local: `${dir}/${f}`, bucket: "docs-private", path: `marketing-video/${path.basename(dir)}/${f}`,
      }))
    : [];

if (pull) {
  for (const dir of ["shots", "vo"]) {
    const { data, error } = await db.storage.from("docs-private").list(`marketing-video/${dir}`, { limit: 1000 });
    if (error) throw error;
    mkdirSync(`marketing/video/${dir}`, { recursive: true });
    for (const f of data) {
      const r = await db.storage.from("docs-private").download(`marketing-video/${dir}/${f.name}`);
      if (r.error) throw r.error;
      writeFileSync(`marketing/video/${dir}/${f.name}`, Buffer.from(await r.data.arrayBuffer()));
    }
  }
  console.log("Pulled marketing/video/{shots,vo}");
  process.exit(0);
}

const files = [
  { local: "public/video/calllead-tour.mp4", bucket: "media-public", path: "video/v1/calllead-tour.mp4", cache: "31536000" },
  { local: "public/downloads/calllead.apk", bucket: "releases", path: "android/calllead.apk", cache: "60" },
  ...marketing("marketing/video/shots"),
  ...marketing("marketing/video/vo"),
];
const missing = files.slice(0, 2).filter((f) => !existsSync(f.local));
if (missing.length) throw new Error(`Missing: ${missing.map((f) => f.local).join(", ")}`);

if (!dry) {
  for (const [name, isPublic] of Object.entries(BUCKETS)) {
    const { error } = await db.storage.createBucket(name, { public: isPublic });
    if (error && !/already exists/i.test(error.message)) throw error;
    const { data, error: e2 } = await db.storage.getBucket(name);
    if (e2) throw e2;
    if (data.public !== isPublic) throw new Error(`Bucket ${name} exists with the wrong visibility`);
  }
}

const map = {};
for (const f of files) {
  const body = readFileSync(f.local);
  const mime = MIME[path.extname(f.local)];
  const isPrivate = !BUCKETS[f.bucket];
  if (!dry) {
    const up = await db.storage.from(f.bucket).upload(f.path, body, { contentType: mime, upsert: true, cacheControl: f.cache || "3600" });
    if (up.error) throw new Error(`${f.local}: ${up.error.message}`);
    const row = await db.from("assets").upsert(
      { bucket: f.bucket, path: f.path, mime_type: mime, size_bytes: body.length,
        sha256: createHash("sha256").update(body).digest("hex"), is_private: isPrivate, version: 1 },
      { onConflict: "bucket,path,version" },
    );
    if (row.error) throw new Error(`assets table: ${row.error.message} (did you run the SQL migration?)`);
  }
  map[f.local] = isPrivate ? `private:${f.bucket}/${f.path}` : db.storage.from(f.bucket).getPublicUrl(f.path).data.publicUrl;
  console.log(`${dry ? "[dry] " : ""}${f.local} -> ${map[f.local]}`);
}
if (!dry) writeFileSync("asset-url-map.json", JSON.stringify(map, null, 2) + "\n");
