export class NextResponse extends Response {
  static json(body, init) {
    return new NextResponse(JSON.stringify(body), { ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  }
}
export const after = (fn) => void fn();
