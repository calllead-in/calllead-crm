// Old home-screen icon address (already installed web apps may still ask for it): send to the CallLead icon.
export function GET(request) {
  return Response.redirect(new URL("/brand/calllead-icon-192.png", request.url), 308);
}
