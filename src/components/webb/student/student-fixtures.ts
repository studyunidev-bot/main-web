export const seededScores = [
  {
    id: "tgat1",
    name: "TGAT1 การสื่อสารภาษาอังกฤษ",
    score: 60.7,
    color: "#0066a7",
  },
  {
    id: "tgat2",
    name: "TGAT2 การคิดอย่างมีเหตุผล",
    score: 67.4,
    color: "#ff673f",
  },
  { id: "tgat3", name: "TGAT3 สมรรถนะการทำงาน", score: 54.6, color: "#4168ff" },
];

export type ExamSkill = {
  name: string;
  total: number;
  start: number;
  score: string;
  correct: number;
  wrong: number;
  correctText?: string;
  wrongText?: string;
};

export type ExamPartReport = {
  id: string;
  label: string;
  title: string;
  englishTitle: string;
  score: string;
  correct: number;
  wrong: number;
  total: number;
  color: string;
  skills: ExamSkill[];
};

export const examPartReports: Record<string, ExamPartReport> = {
  tgat1: {
    id: "TGAT1",
    label: "TGAT1 · 91",
    title: "การสื่อสารภาษาอังกฤษ",
    englishTitle: "English Communication",
    score: "60.7",
    correct: 36,
    wrong: 14,
    total: 60,
    color: "#006ab5",
    skills: [
      {
        name: "Speaking Skill",
        total: 30,
        start: 1,
        score: "31.7/50",
        correct: 19,
        wrong: 11,
      },
      {
        name: "Reading Skill",
        total: 30,
        start: 1,
        score: "29/50",
        correct: 17,
        wrong: 13,
      },
    ],
  },
  tgat2: {
    id: "TGAT2",
    label: "TGAT2 · 92",
    title: "การคิดอย่างมีเหตุผล",
    englishTitle: "Critical & Logical Thinking",
    score: "67.4",
    correct: 54,
    wrong: 14,
    total: 80,
    color: "#ff6638",
    skills: [
      {
        name: "ความสามารถทางภาษา",
        total: 20,
        start: 1,
        score: "15/20",
        correct: 13,
        wrong: 7,
      },
      {
        name: "ความสามารถทางตัวเลข",
        total: 20,
        start: 21,
        score: "14/20",
        correct: 14,
        wrong: 6,
      },
      {
        name: "ความสามารถทางมิติสัมพันธ์",
        total: 20,
        start: 41,
        score: "14/20",
        correct: 14,
        wrong: 6,
      },
      {
        name: "ความสามารถทางเหตุผล",
        total: 20,
        start: 61,
        score: "13/20",
        correct: 13,
        wrong: 7,
      },
    ],
  },
  tgat3: {
    id: "TGAT3",
    label: "TGAT3 · 93",
    title: "สมรรถนะการทำงาน",
    englishTitle: "Future Workforce Competency",
    score: "54.6",
    correct: 41,
    wrong: 19,
    total: 60,
    color: "#3b66ff",
    skills: [
      {
        name: "การสร้างคุณค่าและนวัตกรรม",
        total: 15,
        start: 1,
        score: "15.42/25",
        correct: 9.25,
        wrong: 9.58,
        correctText: "9.25",
        wrongText: "9.58",
      },
      {
        name: "การแก้ไขปัญหาที่ซับซ้อน",
        total: 15,
        start: 16,
        score: "7.50/25",
        correct: 4.5,
        wrong: 10.5,
        correctText: "4.5",
        wrongText: "10.5",
      },
      {
        name: "การบริหารจัดการอารมณ์",
        total: 15,
        start: 31,
        score: "15/25",
        correct: 9,
        wrong: 6,
        correctText: "9",
        wrongText: "6",
      },
      {
        name: "การเป็นพลเมืองที่มีส่วนร่วมของสังคม",
        total: 15,
        start: 46,
        score: "16.67/25",
        correct: 10,
        wrong: 5,
        correctText: "10",
        wrongText: "5",
      },
    ],
  },
};


export const TGAT1_SPEAKING_QUESTIONS = [
  { no: 1, ans: "A", correct: true, score: "1.00" },
  { no: 2, ans: "C", correct: true, score: "1.00" },
  { no: 3, ans: "B", correct: true, score: "1.00" },
  { no: 4, ans: "C", correct: true, score: "1.00" },
  { no: 5, ans: "B", correct: true, score: "1.00" },
  { no: 6, ans: "C", correct: false, score: "1.00" },
  { no: 7, ans: "A", correct: true, score: "1.00" },
  { no: 8, ans: "C", correct: false, score: "1.00" },
  { no: 9, ans: "A", correct: true, score: "1.00" },
  { no: 10, ans: "C", correct: true, score: "1.00" },
  { no: 11, ans: "A", correct: true, score: "1.00" },
  { no: 12, ans: "C", correct: true, score: "1.00" },
  { no: 13, ans: "A", correct: true, score: "1.00" },
  { no: 14, ans: "C", correct: false, score: "1.00" },
  { no: 15, ans: "A", correct: true, score: "1.00" },
  { no: 16, ans: "B", correct: false, score: "1.00" },
  { no: 17, ans: "B", correct: false, score: "1.00" },
  { no: 18, ans: "C", correct: false, score: "1.00" },
  { no: 19, ans: "D", correct: false, score: "1.00" },
  { no: 20, ans: "C", correct: true, score: "1.00" },
  { no: 21, ans: "B", correct: false, score: "1.00" },
  { no: 22, ans: "C", correct: false, score: "1.00" },
  { no: 23, ans: "A", correct: true, score: "1.00" },
  { no: 24, ans: "A", correct: true, score: "1.00" },
  { no: 25, ans: "B", correct: true, score: "1.00" },
  { no: 26, ans: "D", correct: false, score: "1.00" },
  { no: 27, ans: "A", correct: false, score: "1.00" },
  { no: 28, ans: "C", correct: false, score: "1.00" },
  { no: 29, ans: "D", correct: true, score: "1.00" },
  { no: 30, ans: "B", correct: true, score: "1.00" },
];

export const TGAT1_READING_QUESTIONS = [
  { no: 1, ans: "A", correct: true, score: "1.00" },
  { no: 2, ans: "C", correct: true, score: "1.00" },
  { no: 3, ans: "B", correct: true, score: "1.00" },
  { no: 4, ans: "C", correct: true, score: "1.00" },
  { no: 5, ans: "B", correct: true, score: "1.00" },
  { no: 6, ans: "C", correct: false, score: "1.00" },
  { no: 7, ans: "A", correct: true, score: "1.00" },
  { no: 8, ans: "C", correct: false, score: "1.00" },
  { no: 9, ans: "A", correct: true, score: "1.00" },
  { no: 10, ans: "C", correct: false, score: "1.00" },
  { no: 11, ans: "A", correct: false, score: "1.00" },
  { no: 12, ans: "C", correct: false, score: "1.00" },
  { no: 13, ans: "A", correct: true, score: "1.00" },
  { no: 14, ans: "C", correct: false, score: "1.00" },
  { no: 15, ans: "A", correct: true, score: "1.00" },
  { no: 16, ans: "B", correct: false, score: "1.00" },
  { no: 17, ans: "B", correct: false, score: "1.00" },
  { no: 18, ans: "C", correct: false, score: "1.00" },
  { no: 19, ans: "D", correct: false, score: "1.00" },
  { no: 20, ans: "C", correct: true, score: "1.00" },
  { no: 21, ans: "B", correct: false, score: "1.00" },
  { no: 22, ans: "C", correct: false, score: "1.00" },
  { no: 23, ans: "A", correct: true, score: "1.00" },
  { no: 24, ans: "A", correct: false, score: "1.00" },
  { no: 25, ans: "B", correct: true, score: "1.00" },
  { no: 26, ans: "D", correct: false, score: "1.00" },
  { no: 27, ans: "A", correct: false, score: "1.00" },
  { no: 28, ans: "C", correct: false, score: "1.00" },
  { no: 29, ans: "D", correct: false, score: "1.00" },
  { no: 30, ans: "B", correct: false, score: "1.00" },
];


export type QuestionResult = {
  no: string | number;
  ans: string;
  correct?: boolean;
  score: string;
  maxScore?: string;
  badge?: string;
  note?: string;
  isWrong?: boolean;
};

export const TGAT3_SKILL1_QUESTIONS: QuestionResult[] = [
  { no: 1, ans: "C", badge: "1", score: "0.00", isWrong: true },
  { no: 2, ans: "2,3,4", badge: "1", score: "1.00", note: "หลายข้อ" },
  {
    no: "3 -4",
    ans: "D",
    badge: "double-check",
    score: "2.00",
    note: "เชื่อมโยง",
  },
  { no: 5, ans: "2,4", badge: "0.5", score: "0.5", note: "หลายข้อ" },
  { no: 6, ans: "D", badge: "1", score: "0.00", isWrong: true },
  { no: 6, ans: "1,2,4", badge: "1", score: "1.00", note: "หลายข้อ" },
  { no: 7, ans: "1,2,4", badge: "1", score: "0.00", isWrong: true },
  {
    no: "8-9",
    ans: "A/D",
    badge: "double-check",
    score: "2.00",
    note: "หลายข้อ",
  },
  { no: 10, ans: "C", badge: "1", score: "0.75" },
  { no: 11, ans: "2,3", badge: "1", score: "1.00", note: "หลายข้อ" },
  { no: 12, ans: "2,3", badge: "0.75", score: "0.75", note: "หลายข้อ" },
  {
    no: "13-14",
    ans: "D/C",
    badge: "cross",
    score: "0.00",
    note: "เชื่อมโยง",
    isWrong: true,
  },
  { no: 15, ans: "1,2", badge: "1", score: "1.00", note: "หลายข้อ" },
];

export const TGAT3_SKILL2_QUESTIONS: QuestionResult[] = [
  { no: 16, ans: "4", badge: "0.5", score: "0.50", note: "หลายข้อ" },
  { no: 17, ans: "C", badge: "0", score: "0.00", isWrong: true },
  { no: 18, ans: "A", badge: "0.25", score: "0.25" },
  { no: 19, ans: "2,4", badge: "0", score: "0.00", isWrong: true },
  { no: 20, ans: "D", badge: "1", score: "0.00", isWrong: true },
  { no: 21, ans: "1,2,4", badge: "1", score: "1.00", note: "หลายข้อ" },
  { no: 22, ans: "1,2,4", badge: "1", score: "0.00", isWrong: true },
  { no: 23, ans: "A/D", badge: "double-check", score: "2.00", note: "หลายข้อ" },
  { no: 24, ans: "C", badge: "1", score: "0.75" },
  { no: 25, ans: "A", badge: "0", score: "0.00", isWrong: true },
  { no: 26, ans: "B", badge: "0.25", score: "0.25" },
  { no: 27, ans: "1,2,4", badge: "1", score: "1.00", note: "หลายข้อ" },
  { no: 28, ans: "1", badge: "0.25", score: "0.25", note: "หลายข้อ" },
  { no: 29, ans: "A", badge: "0.25", score: "0.25" },
  { no: 30, ans: "C", badge: "0", score: "0.00", isWrong: true },
];

export const TGAT3_SKILL3_QUESTIONS: QuestionResult[] = [
  { no: 31, ans: "D", badge: "check", score: "1.00", correct: true },
  { no: 32, ans: "C", badge: "check", score: "1.00", correct: true },
  { no: 33, ans: "C", badge: "check", score: "1.00", correct: true },
  { no: 34, ans: "D", badge: "check", score: "1.00", correct: true },
  { no: 35, ans: "B", badge: "cross", score: "0.00", isWrong: true },
  { no: 36, ans: "A", badge: "check", score: "1.00", correct: true },
  { no: 37, ans: "B", badge: "cross", score: "0.00", isWrong: true },
  { no: 38, ans: "B", badge: "cross", score: "0.00", isWrong: true },
  { no: 39, ans: "A", badge: "cross", score: "0.00", isWrong: true },
  { no: 40, ans: "C", badge: "check", score: "1.00", correct: true },
  { no: 41, ans: "C", badge: "check", score: "1.00", correct: true },
  { no: 42, ans: "D", badge: "check", score: "1.00", correct: true },
  { no: 43, ans: "B", badge: "check", score: "1.00", correct: true },
  { no: 44, ans: "A", badge: "cross", score: "0.00", isWrong: true },
  { no: 45, ans: "A", badge: "cross", score: "0.00", isWrong: true },
];

export const TGAT3_SKILL4_QUESTIONS: QuestionResult[] = [
  { no: 46, ans: "D", badge: "check", score: "1.00", correct: true },
  { no: 47, ans: "C", badge: "check", score: "1.00", correct: true },
  { no: 48, ans: "C", badge: "check", score: "1.00", correct: true },
  { no: 49, ans: "D", badge: "check", score: "1.00", correct: true },
  { no: 50, ans: "B", badge: "cross", score: "0.00", isWrong: true },
  { no: 51, ans: "A", badge: "check", score: "1.00", correct: true },
  { no: 52, ans: "B", badge: "check", score: "1.00", correct: true },
  { no: 53, ans: "B", badge: "cross", score: "0.00", isWrong: true },
  { no: 54, ans: "A", badge: "cross", score: "0.00", isWrong: true },
  { no: 55, ans: "C", badge: "check", score: "1.00", correct: true },
  { no: 56, ans: "C", badge: "check", score: "1.00", correct: true },
  { no: 57, ans: "D", badge: "check", score: "1.00", correct: true },
  { no: 58, ans: "B", badge: "check", score: "1.00", correct: true },
  { no: 59, ans: "A", badge: "cross", score: "0.00", isWrong: true },
  { no: 60, ans: "A", badge: "cross", score: "0.00", isWrong: true },
];


export const AVATAR_PRESETS = [
  {
    id: "preset-1",
    label: "นักเรียน 1",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%230284c7'/><circle cx='50' cy='38' r='20' fill='%23fde047'/><path d='M22 88c0-18 12-28 28-28s28 10 28 28' fill='%23ffffff'/><circle cx='43' cy='36' r='2.5' fill='%230f172a'/><circle cx='57' cy='36' r='2.5' fill='%230f172a'/><path d='M46 45q4 3 8 0' stroke='%230f172a' stroke-width='2' fill='none' stroke-linecap='round'/><path d='M30 28q20-15 40 0c-5-12-35-12-40 0z' fill='%231e293b'/></svg>",
  },
  {
    id: "preset-2",
    label: "นักเรียน 2",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%23f43f5e'/><circle cx='50' cy='38' r='20' fill='%23fed7aa'/><path d='M20 88c0-18 13-28 30-28s30 10 30 28' fill='%23ffffff'/><circle cx='43' cy='36' r='2.5' fill='%230f172a'/><circle cx='57' cy='36' r='2.5' fill='%230f172a'/><path d='M46 45q4 3 8 0' stroke='%230f172a' stroke-width='2' fill='none' stroke-linecap='round'/><path d='M25 36c0-15 15-22 25-22s25 7 25 22c0 8-3 15-7 18 3-10-4-16-18-16s-21 6-18 16c-4-3-7-10-7-18z' fill='%237c2d12'/></svg>",
  },
  {
    id: "preset-3",
    label: "นักเรียน 3",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%2310b981'/><circle cx='50' cy='38' r='20' fill='%23ffedd5'/><path d='M22 88c0-18 12-28 28-28s28 10 28 28' fill='%23ffffff'/><rect x='36' y='32' width='12' height='9' rx='2' fill='none' stroke='%230f172a' stroke-width='2'/><rect x='52' y='32' width='12' height='9' rx='2' fill='none' stroke='%230f172a' stroke-width='2'/><line x1='48' y1='36' x2='52' y2='36' stroke='%230f172a' stroke-width='2'/><path d='M47 46q3 2 6 0' stroke='%230f172a' stroke-width='2' fill='none' stroke-linecap='round'/><path d='M30 26q20-12 40 0c-4-10-36-10-40 0z' fill='%23334155'/></svg>",
  },
  {
    id: "preset-4",
    label: "นักเรียน 4",
    url: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='%238b5cf6'/><circle cx='50' cy='38' r='20' fill='%23fef08a'/><path d='M22 88c0-18 12-28 28-28s28 10 28 28' fill='%23ffffff'/><circle cx='43' cy='36' r='2.5' fill='%230f172a'/><circle cx='57' cy='36' r='2.5' fill='%230f172a'/><path d='M46 45q4 3 8 0' stroke='%230f172a' stroke-width='2' fill='none' stroke-linecap='round'/><path d='M26 38a5 7 0 0 0 0 14h3v-14zm48 0v14h3a5 7 0 0 0 0-14z' fill='%23f59e0b'/><path d='M28 38a22 22 0 0 1 44 0' stroke='%23f59e0b' stroke-width='4' fill='none'/></svg>",
  },
];

