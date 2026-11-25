import { clearStudentSessionCookie, isSameOriginMutation } from "@/server/webb/student-auth";

export async function POST(request: Request) {
  if (!isSameOriginMutation(request)) return Response.json({ ok: false, error: "คำขอไม่ถูกต้อง" }, { status: 403 });
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearStudentSessionCookie(request) } });
}
