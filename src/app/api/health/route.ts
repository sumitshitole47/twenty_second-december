export function GET() {
  return Response.json({ status: "ok", app: "classrescue" }, { status: 200 });
}
