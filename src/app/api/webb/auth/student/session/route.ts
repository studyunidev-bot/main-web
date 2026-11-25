import { getWebbStudentIdentity, publicStudentProfile } from "@/server/webb/student-auth";

export async function GET(request: Request) {
  const identity = await getWebbStudentIdentity(request);
  if (!identity) return Response.json({ ok: false, error: "Authentication required" }, { status: 401 });
  return Response.json({ ok: true, student: publicStudentProfile(identity.student) });
}
