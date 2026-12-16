// Central settings for call-recording storage. Everything can be changed with env vars (Vercel),
// no code edits needed.

const num = (v, fallback) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const RECORDING_BUCKET = process.env.RECORDINGS_BUCKET || "call-recordings";

// Largest single recording accepted.
export const MAX_RECORDING_BYTES = num(process.env.RECORDING_MAX_MB, 25) * 1024 * 1024;

// Free storage per company until they buy more, and auto-delete age.
export const DEFAULT_TENANT_QUOTA_BYTES = num(process.env.DEFAULT_TENANT_STORAGE_MB, 100) * 1024 * 1024;
export const DEFAULT_RETENTION_DAYS = num(process.env.DEFAULT_RECORDING_RETENTION_DAYS, 7);

// Quota is MEASURED always, but uploads are only REFUSED when this is "true"
// (turn it on together with the storage-purchase screen).
export const ENFORCE_QUOTA = process.env.RECORDING_QUOTA_ENFORCE === "true";

export const AUDIO_EXT = {
  "audio/mp4": "m4a",
  "audio/m4a": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/amr": "amr",
  "audio/3gpp": "3gp",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/ogg": "ogg",
  "audio/opus": "opus",
};

export const RECORDING_STATES = ["none", "pending", "uploaded", "failed", "not_found", "blocked_quota"];
