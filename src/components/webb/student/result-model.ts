import { TGAT1_SPEAKING_QUESTIONS, TGAT1_READING_QUESTIONS, TGAT3_SKILL1_QUESTIONS, TGAT3_SKILL2_QUESTIONS, TGAT3_SKILL3_QUESTIONS, TGAT3_SKILL4_QUESTIONS, type ExamSkill, type QuestionResult } from "./student-fixtures";

export function maskCitizenId(id?: string): string {
  if (!id) return "1-67**-*****-34-1";
  const raw = id.trim();
  const withAsterisks = raw.replace(/[xX]/g, "*");
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 13) {
    return `${digits[0]}-${digits.slice(1, 3)}**-*****-${digits.slice(10, 12)}-${digits[12]}`;
  }
  if (/^\d-\d{2}[*\d]{2}-[*\d]{5}-\d{2}-\d$/.test(withAsterisks)) {
    return withAsterisks.replace(
      /^(\d-\d{2})[*\d]{2}-[*\d]{5}(-\d{2}-\d)$/,
      "$1**-*****$2",
    );
  }
  if (withAsterisks.includes("-")) {
    const parts = withAsterisks.split("-");
    if (parts.length === 5) {
      const p1 =
        parts[1].length >= 2 ? `${parts[1].slice(0, 2)}**` : `${parts[1]}**`;
      return `${parts[0]}-${p1}-*****-${parts[3]}-${parts[4]}`;
    }
  }
  return withAsterisks.length > 5 ? withAsterisks : "1-67**-*****-34-1";
}


export function getSubResultQuestions(
  partId: string,
  skillName: string,
  skillIndex: number,
  skill: ExamSkill,
): QuestionResult[] {
  const pid = partId.toLowerCase();
  if (pid === "tgat1") {
    if (skillName.toLowerCase().includes("speaking")) {
      return TGAT1_SPEAKING_QUESTIONS;
    }
    if (skillName.toLowerCase().includes("reading")) {
      return TGAT1_READING_QUESTIONS;
    }
  }

  if (pid === "tgat3") {
    if (skillIndex === 0 || skillName.includes("สร้างคุณค่า")) {
      return TGAT3_SKILL1_QUESTIONS;
    }
    if (skillIndex === 1 || skillName.includes("แก้ไขปัญหา")) {
      return TGAT3_SKILL2_QUESTIONS;
    }
    if (skillIndex === 2 || skillName.includes("บริหารจัดการอารมณ์")) {
      return TGAT3_SKILL3_QUESTIONS;
    }
    if (skillIndex === 3 || skillName.includes("พลเมือง")) {
      return TGAT3_SKILL4_QUESTIONS;
    }
  }

  const answerChoices = [
    "A",
    "C",
    "B",
    "C",
    "B",
    "C",
    "A",
    "C",
    "A",
    "C",
    "D",
    "B",
    "A",
    "C",
    "D",
  ];
  return Array.from({ length: skill.total }, (_, index) => {
    const correct = (index * 13) % skill.total < skill.correct;
    const answer =
      answerChoices[(index + skillIndex * 3) % answerChoices.length];
    return {
      no: skill.start + index,
      ans: answer,
      correct,
      score: correct ? "1.00" : "0.00",
    };
  });
}

