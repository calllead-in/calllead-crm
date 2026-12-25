// Opt-in idempotency: only requests that send an Idempotency-Key header are affected.
// Needs table idempotency_keys (migration 20270101_01). Without it, requests run unguarded.
import crypto from "crypto";
import { NextResponse } from "next/server";
import { getServiceSupabase } from "@/lib/supabaseServer";

const TABLE = "idempotency_keys";
const KEEP_MS = 24 * 3600 * 1000;
const STALE_PENDING_MS = 5 * 60 * 1000;
const sha = (v) => crypto.createHash("sha256").update(v).digest("hex");
const fail = (error, status) => NextResponse.json({ error }, { status });

export function withIdempotency(scope, handler) {
  return async function idempotentHandler(req, context) {
    const key = req.headers.get("idempotency-key");
    if (!key) return handler(req, context);
    if (key.length > 200) return fail("Idempotency-Key is too long.", 400);

    let db, id, bodyHash;
    try {
      db = getServiceSupabase();
      bodyHash = sha(await req.clone().text());
      const url = new URL(req.url);
      // Tied to the caller's credential, so one caller can never read another's stored response.
      id = sha([scope, url.pathname + url.search, req.headers.get("authorization") || "", req.headers.get("x-ingest-key") || "", key].join("\n"));

      let { error } = await db.from(TABLE).insert({ key: id, body_hash: bodyHash });
      if (error?.code === "23505") {
        const { data: row } = await db.from(TABLE).select("*").eq("key", id).maybeSingle();
        const age = row ? Date.now() - Date.parse(row.created_at) : Infinity;
        if (row && age < (row.status ? KEEP_MS : STALE_PENDING_MS)) {
          if (row.body_hash !== bodyHash) return fail("Idempotency-Key was already used with a different request.", 422);
          if (!row.status) return fail("This request is still being processed.", 409);
          return new NextResponse(row.response, {
            status: row.status,
            headers: { "Content-Type": "application/json", "Idempotency-Replayed": "true" },
          });
        }
        await db.from(TABLE).delete().eq("key", id);
        ({ error } = await db.from(TABLE).insert({ key: id, body_hash: bodyHash }));
        if (error?.code === "23505") return fail("This request is still being processed.", 409);
      }
      if (error) return handler(req, context);
    } catch {
      return handler(req, context);
    }

    const release = () => db.from(TABLE).delete().eq("key", id);
    let res;
    try {
      res = await handler(req, context);
    } catch (e) {
      await release();
      throw e;
    }
    // Only successes are remembered; failed requests may be retried with the same key.
    if (res.ok) {
      await db.from(TABLE).update({ status: res.status, response: await res.clone().text() }).eq("key", id);
      if (Math.random() < 0.02) await db.from(TABLE).delete().lt("created_at", new Date(Date.now() - KEEP_MS).toISOString());
    } else {
      await release();
    }
    return res;
  };
}
