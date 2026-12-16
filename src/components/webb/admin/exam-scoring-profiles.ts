// Versioned mock-paper profiles. Each entry lists [number of questions, maximum points]
// per category in paper order. Published snapshots retain the selected profile ID.
export const examScoringProfiles = {
  "tgat1-equal-v1": { label: "TGAT1 · Speaking / Reading 50/50 · น้ำหนักข้อละ 1", sections: [[30, 50], [30, 50]] },
  "tgat2-v1": { label: "TGAT2 · 80 ข้อ 100 คะแนน", sections: [] },
  "tpat2-component-v1": { label: "TPAT2 · หนึ่งวิชาย่อย 50 ข้อ 100 คะแนน เฉลี่ยเมื่อรวมวิชา", sections: [] },
  "tgat3-v1": { label: "TGAT3 · 4 ด้าน ด้านละ 25 คะแนน", sections: [[15, 25], [15, 25], [15, 25], [15, 25]] },
  "tpat3-v1": { label: "TPAT3 · ความถนัด 60 / ความสนใจ 40", sections: [[45, 60], [25, 40]] },
  "tpat4-v1": { label: "TPAT4 · 24 / 16 / 24 / 36 คะแนน", sections: [[24, 24], [16, 16], [24, 24], [16, 36]] },
  "tpat5-v1": { label: "TPAT5 · ความสามารถพื้นฐาน / คุณลักษณะ 50/50", sections: [[50, 50], [50, 50]] },
  "netsat-language-paper-2570-2": { label: "NETSAT ภาษาไทย/อังกฤษ แบบกระดาษ 2/2570 · อ่าน 60 / เขียน 40", sections: [[30, 60], [20, 40]] },
} as const;
export type ExamScoringProfile = "authored" | keyof typeof examScoringProfiles;
export function isExamScoringProfile(value: unknown): value is ExamScoringProfile {
  return value === "authored" || (typeof value === "string" && Object.hasOwn(examScoringProfiles, value));
}

export function requiresProfileCategories(profile: ExamScoringProfile) {
  return profile !== "authored" && examScoringProfiles[profile].sections.length > 0;
}

export function combinesByMean(profiles: readonly (ExamScoringProfile | undefined)[]) {
  return profiles.length > 1 && (
    profiles.every((p) => p === "tpat2-component-v1") ||
    profiles.every((p) => p === "tgat1-equal-v1" || p === "tgat2-v1" || p === "tgat3-v1")
  );
}
