// One-line JSON security events for the Vercel / server logs ("log suspicious activity").
// Safe on the Edge runtime (no Node imports). Never pass passwords, tokens or full request bodies in here.
export function securityEvent(type, details = {}) {
  try {
    console.warn(JSON.stringify({ security: true, type, at: new Date().toISOString(), ...details }));
  } catch {
    /* logging must never break a request */
  }
}
