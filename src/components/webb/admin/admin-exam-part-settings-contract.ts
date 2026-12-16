import { z } from "zod";
import { examScoringProfiles, isExamScoringProfile, requiresProfileCategories, type ExamScoringProfile } from "./exam-scoring-profiles.ts";

const authoredScoringSchema = z.discriminatedUnion("mode", [
  z.object({ mode: z.literal("single") }).strict(),
  z.object({ mode: z.literal("multiple") }).strict(),
  z.object({
    mode: z.literal("weighted"),
    weightedScores: z.record(z.string().regex(/^(?:[1-9]|10)$/), z.number().min(0).max(100_000)),
  }).strict(),
  z.object({
    mode: z.literal("linked"),
    pairedOrdinal: z.number().int().min(1).max(10_000),
    acceptedPairs: z.array(z.object({
      q1: z.string().regex(/^(?:[1-9]|10)$/),
      q2: z.string().regex(/^(?:[1-9]|10)$/),
      score: z.number().min(0).max(100_000),
    }).strict()).max(100),
  }).strict(),
]);

export type AdminExamPartAnswer = {
  value: string;
  score: number;
  type?: string;
  categoryId?: string;
  scoring?: z.infer<typeof authoredScoringSchema>;
};

export type AdminExamPartSettings = {
  questionCount: number;
  questionStart: number;
  durationMinutes: number;
  choiceCount: number;
  scoreMaximum: number;
  responseMode: AdminExamResponseMode;
  categories?: Array<{ id: string; name: string; position: number; maxScore?: number }>;
  categoryScoring?: boolean;
  scoringProfile?: ExamScoringProfile;
  hideMultipleAnswerLabels?: boolean;
  answers?: AdminExamPartAnswer[];
  examFileName?: string;
  examPdfUrl?: string;
};

export type AdminExamResponseMode = "single" | "multiple" | "linked";

export const adminExamResponseModes: readonly { value: AdminExamResponseMode; label: string }[] = [
  { value: "single", label: "เลือกคำตอบเดียว · กำหนดเฉลยและคะแนนรายข้อ" },
  { value: "multiple", label: "เลือกหลายคำตอบ · กำหนดชุดเฉลยและคะแนนรายข้อ" },
  { value: "linked", label: "คำตอบเชื่อมโยง/จับคู่ · กำหนดคำตอบที่สัมพันธ์กัน" },
];

const answerEntrySchema = z.object({
  value: z.string(),
  score: z.number(),
  type: z.string().optional(),
  categoryId: z.string().trim().min(1).max(80).optional(),
  scoring: authoredScoringSchema.optional(),
});

const categorySchema = z.object({
  id: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(120),
  position: z.number().int().min(1).max(100),
  maxScore: z.number().positive().max(100_000).optional(),
}).strict();

const categoriesSchema = z.array(categorySchema).max(100)
  .refine((categories) => new Set(categories.map((category) => category.id)).size === categories.length)
  .refine((categories) => new Set(categories.map((category) => category.name.toLocaleLowerCase())).size === categories.length);

export function validateAdminExamPartCategories(value: unknown) {
  const parsed = categoriesSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

const schema = z.object({
  questionCount: z.number().int().min(1).max(10_000),
  questionStart: z.number().int().min(1).max(100_000),
  durationMinutes: z.number().int().min(1).max(1_440),
  choiceCount: z.number().int().min(2).max(10),
  scoreMaximum: z.number().int().min(1).max(100_000),
  responseMode: z.enum(["single", "multiple", "linked"]),
  categories: categoriesSchema.optional(),
  categoryScoring: z.boolean().optional(),
  scoringProfile: z.custom<ExamScoringProfile>(isExamScoringProfile).optional(),
  hideMultipleAnswerLabels: z.boolean().optional(),
  answers: z.array(answerEntrySchema).optional(),
  examFileName: z.string().optional(),
  examPdfUrl: z.string().optional(),
}).strict()
  .refine((value) => value.questionStart + value.questionCount - 1 <= 100_000);

export function validateAdminExamPartSettings(value: unknown): AdminExamPartSettings | null {
  const parsed = schema.safeParse(value);
  return parsed.success ? { ...parsed.data } : null;
}

/** Older standard TGAT1 papers saved raw item weights without the equal-weight profile.
 * Match the subject and the complete published blueprint, independent of database IDs. */
export function resolveStandardTgat1Settings(
  settings: AdminExamPartSettings | null, code: string | null | undefined, title: string | null | undefined,
) {
  if (!settings?.answers || settings.questionCount !== 60) return settings;
  if (settings.scoringProfile && settings.scoringProfile !== "authored" && settings.scoringProfile !== "tgat1-equal-v1") return settings;
  const tgat1 = /^TGAT\s*1(?:$|[\s·:_(–-])/i;
  if (settings.scoringProfile !== "tgat1-equal-v1" &&
    !tgat1.test(code?.trim() ?? "") && !tgat1.test(title?.trim() ?? "")) return settings;
  const standard: AdminExamPartSettings = {
    ...settings, scoringProfile: "tgat1-equal-v1",
    answers: settings.answers.map((answer) => ({ ...answer, score: 1 })),
  };
  return describeCategoryScoringIssue(standard) ? settings : standard;
}

export function describeCategoryScoringIssue(settings: AdminExamPartSettings): string | null {
  const profileId = settings.scoringProfile;
  if (profileId === "tgat2-v1" || profileId === "tpat2-component-v1") {
    const expectedCount = profileId === "tgat2-v1" ? 80 : 50;
    if (settings.questionCount !== expectedCount || settings.scoreMaximum !== 100) return examScoringProfiles[profileId].label;
  }
  if (profileId && profileId !== "authored" && requiresProfileCategories(profileId)) {
    const profile = examScoringProfiles[profileId];
    const groups = (settings.categories ?? []).filter((row) => row.maxScore !== undefined)
      .sort((a, b) => a.position - b.position);
    const expectedCount = profile.sections.reduce((sum, [count]) => sum + count, 0);
    if (!settings.categoryScoring || settings.questionCount !== expectedCount || settings.scoreMaximum !== 100 ||
      settings.answers?.length !== expectedCount || groups.length !== profile.sections.length) {
      return `${profile.label} ต้องมี ${expectedCount} ข้อ ${profile.sections.length} หมวด รวม 100 คะแนน`;
    }
    let offset = 0;
    for (const [index, [count, points]] of profile.sections.entries()) {
      const group = groups[index];
      if (group.maxScore !== points || settings.answers.slice(offset, offset + count).some((a) => a.categoryId !== group.id)) {
        return `${profile.label} · หมวดที่ ${index + 1} ต้องมี ${count} ข้อตามลำดับ เต็ม ${points} คะแนน`;
      }
      offset += count;
    }
    if (settings.scoringProfile === "tgat1-equal-v1") {
      const invalid = settings.answers.findIndex((answer) => answer.score !== 1 ||
        (answer.type ?? settings.responseMode) !== "single" || (answer.scoring && answer.scoring.mode !== "single") ||
        !/^[1-4]$/.test(answer.value.trim()));
      if (invalid >= 0) return `TGAT1 ข้อ ${settings.questionStart + invalid} ต้องเป็นข้อเลือกตอบเดียว เฉลย 1–4 น้ำหนัก 1`;
    }
  }
  if (!settings.categoryScoring) return null;
  const categories = new Map((settings.categories ?? []).map((category) => [category.id, category]));
  const used = new Set<string>();
  const answers = settings.answers ?? [];
  for (let index = 0; index < settings.questionCount; index++) {
    const answer = answers[index];
    const number = settings.questionStart + index;
    const category = answer?.categoryId && categories.get(answer.categoryId);
    if (!category) return `กรุณาเลือกหมวดคะแนนให้ข้อ ${number}`;
    if (category.maxScore === undefined) return `กรุณากำหนดคะแนนเต็มหมวด ${category.name}`;
    if (answer.scoring?.mode === "linked" && answers[answer.scoring.pairedOrdinal - 1]?.categoryId !== category.id) {
      return `ข้อเชื่อมโยง ${number} และ ${settings.questionStart + answer.scoring.pairedOrdinal - 1} ต้องอยู่ในหมวดคะแนนเดียวกัน`;
    }
    used.add(category.id);
  }
  let total = 0;
  for (const category of categories.values()) {
    if (category.maxScore === undefined) continue;
    if (!used.has(category.id)) return `หมวด ${category.name} มีคะแนนเต็มแต่ยังไม่มีข้อสอบ`;
    total += category.maxScore;
  }
  if (Math.abs(total - settings.scoreMaximum) > 1e-8) {
    return `ผลรวมคะแนนเต็มหมวด ${Number(total.toFixed(8))} ต้องเท่ากับคะแนนเต็มพาร์ท ${settings.scoreMaximum}`;
  }
  return null;
}

export function adminExamPartSettingsKey(examSetId: string, partId: string) {
  return `exam-part-settings:${examSetId}:${partId}`;
}

export function adminExamPartDraftKey(examSetId: string, partId: string) {
  return `exam-part-draft:${examSetId}:${partId}`;
}
