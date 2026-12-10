import { NextResponse } from "next/server";
import { EnrollmentSourceType, EnrollmentStatus, ExamRound } from "@prisma/client";
import { gatpatPrisma } from "@/server/gatpat/prisma";
import { GATPATA_SITE_ID } from "@/server/gatpat/access";
import { getPortalStudentId, portalIsOpen } from "@/server/gatpat/portal-security";

export const dynamic = "force-dynamic";

const activeStudent = { siteId: GATPATA_SITE_ID, deletedAt: null };
const legacyOnsiteSchedule = [
  { id: 1, time: "08.00 น. เป็นต้นไป", activity: "ลงทะเบียนเข้าร่วมกิจกรรม" },
  { id: 2, time: "09.00-12.00 น.", activity: "ติวเข้มวิชาการ TGAT1 การสื่อสารภาษาอังกฤษ" },
  { id: 3, time: "12.00-13.00 น.", activity: "พักรับประทานอาหาร" },
  { id: 4, time: "13.00-14.30 น.", activity: "ติวเข้มวิชาการ TGAT2 การคิดอย่างมีเหตุผล" },
  { id: 5, time: "14.30-16.00 น.", activity: "ติวเข้มวิชาการ TGAT3 สมรรถนะการทำงาน" },
];

function formatVenueTime(minutes: number | null | undefined) {
  if (minutes == null || !Number.isInteger(minutes) || minutes < 0 || minutes >= 24 * 60) return undefined;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

function formatRegistrationTime(time: Date | null) {
  return time?.toLocaleTimeString("th-TH", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function getImportedRoundTimes(label: string | null, round: ExamRound) {
  const match = label?.trim().match(/^รอบ(เช้า|บ่าย)\s*:\s*(?:เวลา\s*)?(\d{1,2})[:.](\d{2})\s*[-–]\s*(\d{1,2})[:.](\d{2})\s*น\.?$/);
  const roundName = round === ExamRound.MORNING ? "เช้า" : "บ่าย";
  if (!match || match[1] !== roundName || Number(match[3]) >= 60 || Number(match[5]) >= 60) return undefined;

  const start = formatVenueTime(Number(match[2]) * 60 + Number(match[3]));
  const end = formatVenueTime(Number(match[4]) * 60 + Number(match[5]));
  return start && end && start < end ? [start, end] as const : undefined;
}

function getOnsiteVenueTime(start: string | undefined, end: string | undefined) {
  if (start && end) return start < end ? `${start}-${end} น.` : undefined;
  if (start) return `เริ่ม ${start} น.`;
  if (end) return `ถึง ${end} น.`;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await portalIsOpen())) return NextResponse.json({ message: "ขณะนี้ระบบค้นหาปิดให้บริการ" }, { status: 403 });
  const studentId = await getPortalStudentId();
  if (!studentId) return NextResponse.json({ message: "กรุณาค้นหาข้อมูลเพื่อยืนยันรายการก่อน" }, { status: 401 });
  const { id } = await context.params;

  const enrollment = await gatpatPrisma.enrollment.findFirst({
    where: { id, siteId: GATPATA_SITE_ID, studentId, deletedAt: null, student: activeStudent },
    include: {
      student: { select: { id: true, prefix: true, firstNameTh: true, lastNameTh: true, nationalId: true } },
      examLocation: true,
      score: true,
      forfeitRequest: { select: { id: true, status: true, submittedAt: true } },
    },
  });
  if (!enrollment) return NextResponse.json({ message: "ไม่พบข้อมูล" }, { status: 404 });

  const scoreWhere = {
    siteId: GATPATA_SITE_ID,
    academicYear: enrollment.academicYear,
    sourceType: enrollment.sourceType,
    deletedAt: null,
    student: activeStudent,
    status: { in: [EnrollmentStatus.REGISTERED, EnrollmentStatus.PAID] },
    score: { is: { siteId: GATPATA_SITE_ID } },
  };
  const locationScope = enrollment.examLocation?.province
    ? { examLocation: { is: { siteId: GATPATA_SITE_ID, province: enrollment.examLocation.province } } }
    : enrollment.examLocationId
      ? { examLocationId: enrollment.examLocationId }
      : null;

  const [overallCount, locationCount, settings] = await Promise.all([
    enrollment.score ? gatpatPrisma.enrollment.count({ where: scoreWhere }) : 0,
    enrollment.score && locationScope
      ? gatpatPrisma.enrollment.count({ where: { ...scoreWhere, ...locationScope } })
      : null,
    gatpatPrisma.systemSetting.findUnique({
      where: { siteId_key: { siteId: GATPATA_SITE_ID, key: "GENERAL" } },
      select: { googleDriveLink: true, facebookLink: true, lineLink: true, studentExamHeroBannerUrl: true },
    }),
  ]);

  const sourceIsOnsite = enrollment.sourceType === EnrollmentSourceType.ONSITE_EXCEL;
  const eventDate = enrollment.examLocation?.eventDate ?? enrollment.registrationStartAt ?? enrollment.registeredAt ?? enrollment.createdAt;
  const venueStart = formatVenueTime(enrollment.examLocation?.eventStartMinutes);
  const venueEnd = formatVenueTime(enrollment.examLocation?.eventEndMinutes);
  const onsiteVenueTime = sourceIsOnsite ? getOnsiteVenueTime(venueStart, venueEnd) : undefined;
  const importedTimes = enrollment.sourceType === EnrollmentSourceType.SIMULATED_EXCEL
    ? getImportedRoundTimes(enrollment.importedExamRoundLabel, enrollment.examRound)
    : undefined;
  const startTime = venueStart ?? importedTimes?.[0] ?? formatRegistrationTime(enrollment.registrationStartAt);
  const endTime = venueEnd ?? importedTimes?.[1] ?? formatRegistrationTime(enrollment.registrationEndAt);
  const timeLabel = onsiteVenueTime ?? (startTime && endTime && startTime < endTime
    ? `${startTime}-${endTime} น.`
    : `${enrollment.examRound === ExamRound.MORNING ? "09:00-12:00" : "13:00-16:00"} น.`);

  const scoreRows = enrollment.score
    ? ([
        ["TGAT ความถนัดทั่วไป", enrollment.score.tgat, enrollment.score.rankingOverall, enrollment.score.rankingLocation],
        ["TGAT 1 การสื่อสารภาษาอังกฤษ", enrollment.score.tgat1, enrollment.score.rankingOverallTgat1, enrollment.score.rankingLocationTgat1],
        ["TGAT 2 การคิดอย่างมีเหตุผล", enrollment.score.tgat2, enrollment.score.rankingOverallTgat2, enrollment.score.rankingLocationTgat2],
        ["TGAT 3 สมรรถนะการทำงาน", enrollment.score.tgat3, enrollment.score.rankingOverallTgat3, enrollment.score.rankingLocationTgat3],
      ] as const).filter((row) => row[1] != null).map(([examName, score, rankNationwide, rankInVenue], index) => ({
        id: `${enrollment.score!.id}-${index}`,
        examName,
        studentScore: Number(score),
        rankNationwide,
        rankInVenue: locationScope ? rankInVenue : null,
        totalNationwide: overallCount,
        totalInVenue: locationCount,
        province: enrollment.examLocation?.province ?? "",
      }))
    : [];

  return NextResponse.json({
    student: {
      id: enrollment.student.id,
      name: `${enrollment.student.prefix ?? ""}${enrollment.student.firstNameTh} ${enrollment.student.lastNameTh}`.trim(),
      maskedIdentifier: `•••••••••${enrollment.student.nationalId.slice(-4)}`,
    },
    application: {
      id: enrollment.id,
      academicYear: enrollment.academicYear,
      examRound: enrollment.importedExamRoundLabel || `รอบ${enrollment.examRound === "MORNING" ? "เช้า" : "บ่าย"}`,
      status: enrollment.status,
      sourceType: enrollment.sourceType,
      barcode: enrollment.barcode,
      location: enrollment.examLocation?.name ?? "ยังไม่ระบุสนามสอบ",
      province: enrollment.examLocation?.province ?? "",
      address: enrollment.examLocation?.address ?? "",
      dressCode: "ชุดนักเรียน ชุดพละ หรือชุดสุภาพ",
      eventDate: eventDate.toISOString(),
      time: timeLabel,
      forfeitRequest: enrollment.forfeitRequest,
    },
    scores: scoreRows,
    schedule: onsiteVenueTime
      ? [{ id: 1, time: onsiteVenueTime.replaceAll(":", "."), activity: "กิจกรรมติวเข้ม TGAT" }]
      : sourceIsOnsite
        ? legacyOnsiteSchedule
        : [{ id: 1, time: timeLabel, activity: "เข้าห้องสอบ" }],
    settings: {
      googleDriveLink: settings?.googleDriveLink ?? "",
      facebookPageLink: settings?.facebookLink ?? "",
      lineOALink: settings?.lineLink ?? "",
      studentExamHeroBannerUrl: settings?.studentExamHeroBannerUrl ?? "",
    },
    scorePopulation: "จำนวนรายการผลสอบของผู้สมัครที่ยังใช้งานได้ในปีการศึกษาเดียวกัน รวมทุกรอบสอบและรายการที่ไม่มีคะแนน",
  }, { headers: { "Cache-Control": "private, no-store" } });
}
