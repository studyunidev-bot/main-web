"use client";

import { migrateLegacyExamState } from "./mock-exam-state";

import { useEffect, useState } from "react";
import { readCurrentDemoPurchases, examResultStorageKey, readSavedExamAttempt } from "../demo-store";
import { getExamPlan } from "../exam-documents";
import { fetchWebbEntitlementsApi, isLiveWebbApi, mapWebbEntitlements, type WebbEntitlementView } from "../webb-client-api";

export type EnrolledExam = Omit<WebbEntitlementView, "purchaseId"> & {
  purchaseId?: string;
};

export function enrolledExamLabel({ title, set }: Pick<EnrolledExam, "title" | "set">) {
  const setName = set.trim();
  if (!setName) return title;
  const literalSetName = setName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const includesSetName = new RegExp(`(?:^|[\\s(·])ชุด\\s+${literalSetName}(?:$|[\\s)·])`, "iu").test(title);
  return includesSetName ? title : `${title} · ชุด ${setName}`;
}

const examSubjects: Record<
  string,
  { productId: string; title: string; detail: string }
> = {
  tgat: {
    productId: "tgat-full",
    title: "TGAT ความถนัดทั่วไป",
    detail:
      "TGAT1 การสื่อสารภาษาอังกฤษ · TGAT2 การคิดอย่างมีเหตุผล · TGAT3 สมรรถนะการทำงาน",
  },
  "tgat-full": {
    productId: "tgat-full",
    title: "TGAT ความถนัดทั่วไป",
    detail:
      "TGAT1 การสื่อสารภาษาอังกฤษ · TGAT2 การคิดอย่างมีเหตุผล · TGAT3 สมรรถนะการทำงาน",
  },
  tgat1: {
    productId: "tgat1",
    title: "TGAT1 การสื่อสารภาษาอังกฤษ",
    detail: "การสื่อสารภาษาอังกฤษ",
  },
  tgat2: {
    productId: "tgat2",
    title: "TGAT2 การคิดอย่างมีเหตุผล",
    detail: "การคิดอย่างมีเหตุผล",
  },
  tgat3: {
    productId: "tgat3",
    title: "TGAT3 สมรรถนะการทำงาน",
    detail: "สมรรถนะการทำงาน",
  },
  tgat23: {
    productId: "tgat23",
    title: "TGAT2 + TGAT3",
    detail: "การคิดอย่างมีเหตุผล · สมรรถนะการทำงาน",
  },
  tpat1: {
    productId: "tpat1",
    title: "TPAT1 ความถนัดแพทย์",
    detail: "ความถนัดแพทย์",
  },
  tpat2: {
    productId: "tpat2",
    title: "TPAT2 ความถนัดศิลปกรรมศาสตร์",
    detail: "ความถนัดทางศิลปกรรม",
  },
  tpat3: {
    productId: "tpat3",
    title: "TPAT3 ความถนัดด้านวิทยาศาสตร์ เทคโนโลยี และวิศวกรรมศาสตร์",
    detail: "วิทยาศาสตร์ เทคโนโลยี และวิศวกรรมศาสตร์",
  },
  tpat4: {
    productId: "tpat4",
    title: "TPAT4 ความถนัดทางสถาปัตยกรรมศาสตร์",
    detail: "ความถนัดทางสถาปัตยกรรมศาสตร์",
  },
};

export function readEnrolledExams(): EnrolledExam[] {
  try {
    return readCurrentDemoPurchases().flatMap((purchase) => {
      const subjectId =
        purchase.productId === "tgat" ? "tgat-full" : purchase.productId;
      const config = examSubjects[subjectId];
      if (!config) return [];
      const set = purchase.examSet || "A";
      const plan = getExamPlan(config.productId, set);
      const resultKey = examResultStorageKey(config.productId, "purchased", undefined, set, purchase.id);
      let savedAttempt = readSavedExamAttempt(resultKey);
      if (!savedAttempt && !purchase.id) {
        const legacyKey = examResultStorageKey(config.productId, "purchased");
        const legacyAttempt = readSavedExamAttempt(legacyKey);
        if (legacyAttempt) {
          savedAttempt = legacyAttempt;
          migrateLegacyExamState(legacyKey, resultKey);
        }
      }
      const savedStatus =
        savedAttempt?.status &&
        ["available", "in-progress", "submitted", "interrupted"].includes(
          savedAttempt.status,
        )
          ? (savedAttempt.status as EnrolledExam["status"])
          : undefined;
      return [
        {
          subjectId,
          ...config,
          set,
          duration: plan.hasSuppliedExam ? `${plan.durationMinutes} นาที` : "—",
          questions: plan.hasSuppliedExam ? `${plan.questionCount} ข้อ` : "—",
          status: savedStatus || purchase.examStatus || "available",
          purchaseRef: purchase.ref,
          purchaseId: purchase.id,
        },
      ];
    });
  } catch {
    return [];
  }
}

export function useEnrolledExamState() {
  const [items, setItems] = useState<EnrolledExam[]>([]);
  const [loading, setLoading] = useState<boolean>(isLiveWebbApi());
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    if (isLiveWebbApi()) {
      let active = true;
      setLoading(true);
      setError("");
      void fetchWebbEntitlementsApi()
        .then((rows) => {
          if (!active) return;
          if (rows === null) throw new Error("ไม่สามารถโหลดสิทธิ์สอบได้");
          setItems(mapWebbEntitlements(rows));
          setLoading(false);
        })
        .catch((cause: unknown) => {
          if (!active) return;
          setItems([]);
          setError(cause instanceof Error ? cause.message : "ไม่สามารถโหลดรายการสอบได้ กรุณาลองใหม่อีกครั้ง");
          setLoading(false);
        });
      return () => { active = false; };
    }
    const refresh = () => setItems(readEnrolledExams());
    refresh();
    setLoading(false);
    window.addEventListener("storage", refresh);
    window.addEventListener("webb-demo-purchases-updated", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("webb-demo-purchases-updated", refresh);
    };
  }, [reloadKey]);
  return { items, loading, error, reload: () => setReloadKey((value) => value + 1) };
}

export function useEnrolledExams() {
  return useEnrolledExamState().items;
}

