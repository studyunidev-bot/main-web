import { LuChartNoAxesCombined, LuCirclePlay, LuFileText, LuKeyRound, LuLayoutDashboard, LuTag } from "react-icons/lu";
import type { TutorSubject } from "../webb-tutors";
import type { CatalogFlow, CatalogPartSettings } from "../webb-exam-catalog-data";

export function getTgatDefaultChoiceCount(part?: string) {
  const productId = part?.match(/^(TGAT[123])\b/i)?.[1].toLowerCase();
  return productId ? 4 : 1;
}


export type PartModalState = {
  mode: "add" | "edit" | "manage";
  part?: string;
  name: string;
  questionCount: string;
  durationMinutes: string;
  choiceCount: string;
  scoreMaximum: string;
  examFileName: string;
  answerFileName: string;
  answers: { value: string; score: string; type?: string }[];
  contentStatus: NonNullable<CatalogPartSettings["contentStatus"]>;
  tutorDraft?: TutorSubject;
  tutorId?: string;
  error?: string;
};
export type { FamilyContentDraft } from "./catalog-adapters";

export type SetManagementTab =
  | "overview"
  | "content"
  | "offers"
  | "access"
  | "results"
  | "solutions";
export type ImagePreview = { src: string; alt: string; width: number; height: number };
export const setManagementTabs: { id: SetManagementTab; label: string }[] = [
  { id: "overview", label: "ภาพรวมชุด" },
  { id: "content", label: "ข้อสอบและเฉลย" },
  { id: "offers", label: "รูปแบบการเปิดใช้" },
  { id: "access", label: "สิทธิ์และคำร้อง" },
  { id: "results", label: "ผลสอบและ Ranking" },
  { id: "solutions", label: "สื่อเฉลย" },
];

export const managementTabIcons: Record<SetManagementTab, typeof LuLayoutDashboard> = {
  overview: LuLayoutDashboard,
  content: LuFileText,
  offers: LuTag,
  access: LuKeyRound,
  results: LuChartNoAxesCombined,
  solutions: LuCirclePlay,
};

export function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatPrice(price: number) {
  return `${new Intl.NumberFormat("th-TH").format(price)} บาท`;
}

export function samplePayPrice(price: number) {
  return (
    ({ 100: 110, 179: 197, 180: 198, 249: 274 } as Record<number, number>)[
    price
    ] ?? price
  );
}

export function flowText(flow: CatalogFlow) {
  return flow === "set-first"
    ? "ประเภทสอบ → ชุด → พาร์ท/แพ็กเกต"
    : "ประเภทสอบ → วิชาย่อย → ชุด → แพ็กเกต";
}

export function compressCoverImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("เลือกไฟล์รูปภาพก่อน"));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error("รูปภาพต้องมีขนาดไม่เกิน 8 MB"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("อ่านไฟล์รูปภาพไม่สำเร็จ"));
    reader.onload = () => {
      const image = new window.Image();
      image.onerror = () => reject(new Error("เปิดไฟล์รูปภาพไม่สำเร็จ"));
      image.onload = () => {
        const scale = Math.min(1, 1200 / image.width, 800 / image.height);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("เตรียมรูปภาพไม่สำเร็จ"));
          return;
        }
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/webp", 0.82));
      };
      image.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

