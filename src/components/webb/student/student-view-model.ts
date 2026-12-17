export type StudentMode =
  | "student"
  | "overview"
  | "profile"
  | "personal"
  | "solutions"
  | "results"
  | "ranking"
  | "exam"
  | "detail"
  | "subresults";
export type StudentView =
  | "overview"
  | "exam"
  | "results"
  | "solutions"
  | "ranking"
  | "profile"
  | "detail"
  | "subresults"
  | "personal";

export const studentViewTitles: Record<StudentView, string> = {
  overview: "ภาพรวมผู้เรียน",
  exam: "ห้องสอบ",
  results: "ผลการฝึกสอบ",
  solutions: "เฉลยข้อสอบ",
  ranking: "อันดับผู้เข้าสอบ",
  profile: "ข้อมูลส่วนตัว",
  detail: "รายละเอียดผลสอบ",
  subresults: "วิเคราะห์ผลสอบรายพาร์ท",
  personal: "ข้อมูลส่วนตัว",
};

export function readStudentRouteState(search: string, fallback: StudentView, fallbackRankingOpen = false) {
  const params = new URLSearchParams(search);
  const requested = params.get("view") as StudentView | null;
  if (requested === "ranking") {
    return { activeView: "results" as StudentView, rankingOpen: true, selectedPart: params.get("part") || undefined };
  }
  if (requested === "profile") {
    return { activeView: "personal" as StudentView, rankingOpen: false, selectedPart: params.get("part") || undefined };
  }
  const validViews: StudentView[] = ["overview", "exam", "results", "solutions", "detail", "subresults", "personal"];
  return {
    activeView: requested && validViews.includes(requested) ? requested : fallback,
    rankingOpen: fallbackRankingOpen,
    selectedPart: params.get("part") || undefined,
  };
}

export function studentEnrollmentGroupKey({ family, subjectId }: { family?: { id: string } | null; subjectId: string }) {
  return family ? `family:${family.id}` : `subject:${subjectId}`;
}

export function studentRouteHref(view: StudentView, part?: string, resultId?: string, enrollmentGroup?: string) {
  const params = new URLSearchParams({ view });
  if (part) params.set("part", part);
  if (resultId) params.set("result", resultId);
  if (enrollmentGroup) params.set("enrollment", enrollmentGroup);
  return `/webb/student?${params.toString()}`;
}

export const educationOptions = [
  "มัธยมศึกษาปีที่ 4",
  "มัธยมศึกษาปีที่ 5",
  "มัธยมศึกษาปีที่ 6",
  "มัธยมศึกษาตอนต้น",
  "เด็กซิ่ว",
  "อื่นๆ (ผู้ปกครอง, คุณครู)",
];

export function normalizeEducation(value: string) {
  if (!value || !value.trim()) return "";
  if (educationOptions.includes(value)) return value;
  if (value.includes("6")) return educationOptions[2];
  if (value.includes("5")) return educationOptions[1];
  if (value.includes("4")) return educationOptions[0];
  if (value.includes("ต้น")) return educationOptions[3];
  return educationOptions[5];
}

export function modeToView(mode: StudentMode): StudentView {
  if (mode === "student" || mode === "overview") return "overview";
  if (mode === "exam") return "exam";
  if (mode === "ranking") return "results";
  if (mode === "profile" || mode === "personal") return "personal";
  if (mode === "subresults") return "subresults";
  return mode;
}

