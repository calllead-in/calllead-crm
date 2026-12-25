// Next.js runs this hook for every unhandled server error. Per-request spans come from lib/timing.js.
import { log } from "./lib/log";

export function register() {}

export async function onRequestError(error, request, context) {
  log.error("unhandled_request_error", {
    route: context?.routePath,
    route_type: context?.routeType,
    method: request?.method,
    error,
  });
}
