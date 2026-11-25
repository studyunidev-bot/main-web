import { authorizeWebbAdmin } from "@/server/webb/permissions";
import { getWebbRankedResults } from "@/server/webb/ranking";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const access = await authorizeWebbAdmin("results.read");
  if (!access.ok) return Response.json({ ok: false, error: access.error }, { status: access.status });
  const examVersionId = new URL(request.url).searchParams.get("examVersionId")?.trim();
  if (!examVersionId || examVersionId.length > 128) {
    return Response.json({ ok: false, error: "Exam Version ID is required" }, { status: 400 });
  }
  try {
    const data = await getWebbRankedResults({ examVersionIds: [examVersionId] });
    return Response.json({ ok: true, data, suppressed: data.length === 0 }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "Unable to calculate Ranking" }, { status: 503 });
  }
}
