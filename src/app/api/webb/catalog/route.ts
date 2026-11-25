import { readWebbCatalog } from "@/server/webb/catalog-service";

export const runtime = "nodejs";

export async function GET() {
  try {
    return Response.json(await readWebbCatalog(), { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return Response.json({ ok: false, error: "WebB catalog store unavailable" }, { status: 503 });
  }
}
