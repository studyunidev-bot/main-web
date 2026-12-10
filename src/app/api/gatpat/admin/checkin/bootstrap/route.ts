import { NextResponse } from "next/server";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { gatpatApiError, requireGatpatPrincipal } from "@/server/gatpat/access";
import { readWebAPagination, webAPageMeta } from "@/server/gatpat/admin-pagination";

export const dynamic = "force-dynamic";

async function listScans(siteId: string, sessionId: string, skip: number, take: number) {
  const scans = await gatpatPrisma.checkIn.findMany({
    where: { siteId, sessionId, status: "SUCCESS" },
    orderBy: [{ scannedAt: "desc" }, { id: "desc" }],
    skip,
    take,
    select: {
      id: true,
      scannedAt: true,
      barcode: true,
      enrollment: { select: { student: { select: { firstNameTh: true, lastNameTh: true, nationalId: true } } } },
    },
  });
  return scans.map(({ enrollment: { student }, ...scan }) => ({
    ...scan,
    studentName: `${student.firstNameTh} ${student.lastNameTh}`.trim(),
    nationalId: student.nationalId,
  }));
}

export async function GET(request: Request) {
  try {
    const principal = await requireGatpatPrincipal(["CHECKIN", "STAFF", "ADMIN", "SUPERADMIN"]);
    const params = new URL(request.url).searchParams;
    const [sessions, locations, settings] = await Promise.all([
      gatpatPrisma.checkInSession.findMany({
        where: { siteId: principal.siteId, createdById: principal.userId, isActive: true },
        include: { examLocation: { select: { id: true, name: true, province: true } } },
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
      }),
      gatpatPrisma.examLocation.findMany({ where: { siteId: principal.siteId, active: true }, orderBy: { code: "asc" }, select: { id: true, code: true, name: true, province: true } }),
      gatpatPrisma.systemSetting.findUnique({ where: { siteId_key: { siteId: principal.siteId, key: "GENERAL" } }, select: { isCheckInOpen: true } }),
    ]);
    const counts = sessions.length ? await gatpatPrisma.checkIn.groupBy({
      by: ["sessionId"],
      where: { siteId: principal.siteId, sessionId: { in: sessions.map(({ id }) => id) }, status: "SUCCESS" },
      _count: { _all: true },
    }) : [];
    const countBySession = new Map(counts.map(({ sessionId, _count }) => [sessionId, _count._all]));
    const sessionsWithCounts = sessions.map((session) => ({ ...session, checkedInCount: countBySession.get(session.id) ?? 0 }));
    const isCheckInOpen = settings?.isCheckInOpen !== false;

    if (!params.has("page") && !params.has("pageSize") && !params.has("sessionId")) {
      const sessionsWithRecent = await Promise.all(sessionsWithCounts.map(async (session) => ({
        ...session,
        recentCheckIns: await listScans(principal.siteId, session.id, 0, 10),
      })));
      return NextResponse.json({ sessions: sessionsWithRecent, locations, isCheckInOpen });
    }

    const { page, pageSize } = readWebAPagination(params);
    const requestedSessionId = params.get("sessionId");
    const session = sessionsWithCounts.find((candidate) => candidate.id === requestedSessionId) ?? sessionsWithCounts[0];
    const total = session?.checkedInCount ?? 0;
    const requestedPage = !requestedSessionId || requestedSessionId === session?.id ? page : 1;
    const activePage = Math.min(requestedPage, Math.max(1, Math.ceil(total / pageSize)));
    const items = session && total > 0 ? await listScans(principal.siteId, session.id, (activePage - 1) * pageSize, pageSize) : [];
    return NextResponse.json({
      sessions: sessionsWithCounts,
      locations,
      isCheckInOpen,
      history: { sessionId: session?.id ?? null, meta: webAPageMeta(activePage, pageSize, total), items },
    });
  } catch (error) {
    return gatpatApiError(error);
  }
}
