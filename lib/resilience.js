// Retries and a circuit breaker for outbound calls. State is per server instance.
const MAX_WAIT_MS = 2000;
// These errors mean the request never reached the service, so sending again cannot duplicate anything.
const NOT_SENT = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT"]);

export class CircuitOpenError extends Error {
  constructor() {
    super("The service is temporarily unavailable. Please try again shortly.");
    this.name = "CircuitOpenError";
  }
}

export function createBreaker({ threshold = 5, cooldownMs = 30000, now = Date.now } = {}) {
  let failures = 0;
  let openUntil = 0;
  let probing = false;
  return {
    allow() {
      if (failures < threshold) return true;
      if (now() < openUntil || probing) return false;
      probing = true; // half open: one trial request
      return true;
    },
    success() {
      failures = 0;
      probing = false;
    },
    failure() {
      failures += 1;
      probing = false;
      if (failures >= threshold) openUntil = now() + cooldownMs;
    },
  };
}

const sleepFor = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * send() makes one attempt and returns a Response.
 * idempotent=false (email, push): retried only when the service refused it (429, 503) or was never reached.
 * A timeout is never retried for those, because the message may already have gone out.
 */
export async function resilientRequest(send, { idempotent = false, retries = 1, breaker, sleep = sleepFor } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    if (breaker && !breaker.allow()) throw new CircuitOpenError();
    const backoff = 250 * 2 ** attempt;
    let res;
    try {
      res = await send();
    } catch (error) {
      breaker?.failure();
      const notSent = NOT_SENT.has(error?.cause?.code);
      if (attempt >= retries || !(idempotent || notSent)) throw error;
      await sleep(backoff);
      continue;
    }
    if (res.status >= 500) breaker?.failure();
    else breaker?.success();

    const refused = res.status === 429 || res.status === 503;
    const retryable = refused || (idempotent && res.status >= 500);
    const asked = Number(res.headers?.get("retry-after")) * 1000 || 0;
    if (attempt >= retries || !retryable || asked > MAX_WAIT_MS) return res;
    await res.body?.cancel().catch(() => {});
    await sleep(Math.max(asked, backoff));
  }
}
