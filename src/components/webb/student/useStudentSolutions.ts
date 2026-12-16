"use client";

import { useEffect, useState } from "react";
import { getExamPlan } from "../exam-documents";
import {
  isDemoSolutionPublished,
  readCurrentDemoPurchases,
  type DemoPurchase,
} from "../demo-store";
import {
  readManagedSolutions,
  WEBB_ADMIN_MOCK_UPDATED,
  type ManagedSolution,
} from "./mock-admin-content";
import { isLiveWebbApi } from "../webb-client-api";
import { studentEnrollmentGroupKey } from "./student-view-model";

export type StudentSolutionPurchase = Pick<DemoPurchase, "ref" | "productId" | "examSet" | "version"> & {
  purchaseId?: string;
  productName?: string;
  enrollmentGroup?: string;
};
type StudentSolution = ManagedSolution & { purchaseId?: string; updatedAt?: string };
type PublishedSolutionResponse = {
  id: unknown;
  content: unknown;
  updatedAt?: string;
  releasedAt?: string;
  media?: { pdfUrl?: string | null; videoUrl?: string | null };
};
type PurchaseSolutionGroup = { purchaseId: string; solutionsEligible: boolean; solutions: PublishedSolutionResponse[] };

export function useStudentSolutions() {
  const [eligiblePurchases, setEligiblePurchases] = useState<StudentSolutionPurchase[]>([]);
  const [managedSolutions, setManagedSolutions] = useState<StudentSolution[]>([]);
  const [solutionsPublished, setSolutionsPublished] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (isLiveWebbApi()) {
      let active = true;
      let pending = false;
      const controller = new AbortController();
      async function load(showLoading: boolean) {
        if (pending) return;
        pending = true;
        try {
          if (showLoading) setLoading(true);
          setError("");
          const entRes = await fetch("/api/webb/exam/entitlements", {
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          });
          const entPayload = await entRes.json().catch(() => null);
          if (!entRes.ok || !entPayload?.ok || !Array.isArray(entPayload.data)) {
            throw new Error(typeof entPayload?.error === "string" ? entPayload.error : "โหลดสิทธิ์สอบไม่สำเร็จ");
          }

          const livePurchases: Array<{ id: string; solutionsEligible?: boolean; productId?: string; setName?: string; subjectTitle?: string; order?: { orderRef?: string }; examVersion?: { revision?: number }; family?: { id: string }; subjectId?: string }> = entPayload.data;
          const submitted = livePurchases.filter((purchase) => purchase.solutionsEligible === true);

          if (!active) return;
          if (submitted.length === 0) {
            setEligiblePurchases([]);
            setManagedSolutions([]);
            setSolutionsPublished(true);
            setLoading(false);
            return;
          }

          const loadedManaged: StudentSolution[] = [];
          const eligible: StudentSolutionPurchase[] = [];
          const byPurchase = new Map<string, PurchaseSolutionGroup>();
          for (let offset = 0; offset < submitted.length; offset += 50) {
            const query = new URLSearchParams({ batch: "1" });
            const batch = submitted.slice(offset, offset + 50);
            for (const purchase of batch) {
              if (typeof purchase.id !== "string" || !purchase.id) throw new Error("ข้อมูลสิทธิ์สอบจาก Server ไม่ครบถ้วน");
              query.append("purchaseId", purchase.id);
            }
            const response = await fetch(`/api/webb/student/solutions?${query}`, {
              credentials: "same-origin", cache: "no-store", signal: controller.signal,
            });
            const payload = await response.json().catch(() => null);
            if (!response.ok || !payload?.ok || !Array.isArray(payload.data)) {
              throw new Error(typeof payload?.error === "string" ? payload.error : "โหลดเฉลยไม่สำเร็จ");
            }
            if (!active) return;
            for (const group of payload.data) {
              if (typeof group?.purchaseId !== "string" || typeof group.solutionsEligible !== "boolean" || !Array.isArray(group.solutions)) {
                throw new Error("โหลดเฉลยไม่สำเร็จ");
              }
              byPurchase.set(group.purchaseId, group);
            }
          }

          for (const sp of submitted) {
            const group = byPurchase.get(sp.id);
            if (!group) throw new Error("โหลดเฉลยไม่สำเร็จ");
            if (!group.solutionsEligible) continue;
            if (typeof sp.id !== "string" || typeof sp.productId !== "string" || !sp.productId.trim() ||
              typeof sp.setName !== "string" || !sp.setName.trim() || typeof sp.subjectTitle !== "string" || !sp.subjectTitle.trim()) {
              throw new Error("ข้อมูลสิทธิ์สอบจาก Server ไม่ครบถ้วน");
            }
            const purchaseRef = sp.order?.orderRef || sp.id;
            const productId = sp.productId;
            const examSet = sp.setName;
            const versionLabel = sp.examVersion?.revision
              ? `Revision ${sp.examVersion.revision}`
              : "Live";

            eligible.push({
              purchaseId: sp.id,
              ref: purchaseRef,
              productId,
              productName: sp.subjectTitle,
              examSet,
              version: versionLabel,
              enrollmentGroup: studentEnrollmentGroupKey({
                family: typeof sp.family?.id === "string" ? sp.family : null,
                subjectId: typeof sp.subjectId === "string" ? sp.subjectId : productId,
              }),
            });

            for (const sol of group.solutions) {
              const c = (sol.content || {}) as Record<string, unknown>;
              if (typeof sol.id !== "string" || typeof c.name !== "string" || !c.name.trim() ||
                typeof c.kind !== "string" || !c.kind.trim()) {
                throw new Error("ข้อมูลเฉลยที่เผยแพร่ไม่ครบถ้วน");
              }
              loadedManaged.push({
                id: sol.id,
                purchaseId: sp.id,
                updatedAt: [sol.updatedAt, sol.releasedAt].find((value): value is string =>
                  typeof value === "string" && Number.isFinite(Date.parse(value))),
                productId,
                product: sp.subjectTitle,
                examSet,
                version: versionLabel,
                name: c.name,
                questionNumber: typeof c.questionNumber === "number" ? c.questionNumber : undefined,
                duration: typeof c.duration === "string" ? c.duration : undefined,
                kind: c.kind,
                access: typeof c.access === "string" ? c.access : "",
                active: true,
                pdfUrl: sol.media?.pdfUrl ?? undefined,
                pdfName: typeof c.pdfName === "string" ? c.pdfName : undefined,
                lineUrl: typeof c.lineUrl === "string" ? c.lineUrl : undefined,
                facebookUrl: typeof c.facebookUrl === "string" ? c.facebookUrl : undefined,
                instagramUrl: typeof c.instagramUrl === "string" ? c.instagramUrl : undefined,
                tiktokUrl: typeof c.tiktokUrl === "string" ? c.tiktokUrl : undefined,
                youtubeUrl: typeof c.youtubeUrl === "string" ? c.youtubeUrl : undefined,
                summary: typeof c.summary === "string" ? c.summary : undefined,
                tutor: typeof c.tutor === "string" ? c.tutor : undefined,
                tutorAvatar: typeof c.tutorAvatar === "string" ? c.tutorAvatar : undefined,
                tutorCredential: typeof c.tutorCredential === "string" ? c.tutorCredential : undefined,
                tutorBio: typeof c.tutorBio === "string" ? c.tutorBio : undefined,
                videoUrl: sol.media?.videoUrl ?? undefined,
              });
            }
          }

          if (active) {
            setEligiblePurchases(eligible);
            setManagedSolutions(loadedManaged);
            setSolutionsPublished(true);
            setLoading(false);
          }
        } catch (cause) {
          if (active) {
            setEligiblePurchases([]);
            setManagedSolutions([]);
            setError(cause instanceof Error ? cause.message : "ไม่สามารถโหลดสิทธิ์สอบหรือเฉลยจากระบบได้ กรุณาลองอีกครั้ง");
            setLoading(false);
          }
        } finally {
          pending = false;
        }
      }
      const refreshOnFocus = () => {
        if (document.visibilityState === "visible") void load(false);
      };
      void load(true);
      window.addEventListener("focus", refreshOnFocus);
      document.addEventListener("visibilitychange", refreshOnFocus);

      return () => {
        active = false;
        controller.abort();
        window.removeEventListener("focus", refreshOnFocus);
        document.removeEventListener("visibilitychange", refreshOnFocus);
      };
    }

    // Demo / Mock Mode
    const refresh = () => {
      setManagedSolutions(readManagedSolutions());
      const params = new URLSearchParams(window.location.search);
      const productId = params.get("product");
      const examSet = params.get("set");
      const purchaseRef = params.get("ref");
      const submittedPurchases = readCurrentDemoPurchases().filter((purchase) => {
        if (purchase.examStatus !== "submitted") return false;
        if (purchaseRef && purchase.ref !== purchaseRef) return false;
        if (productId && purchase.productId !== productId) return false;
        if (
          examSet &&
          (purchase.examSet || "A").toUpperCase() !== examSet.toUpperCase()
        )
          return false;
        return getExamPlan(purchase.productId, purchase.examSet || "A").hasSuppliedExam;
      });
      setSolutionsPublished(
        submittedPurchases.every((purchase) =>
          isDemoSolutionPublished(purchase.productId, purchase.examSet || "A", purchase.version),
        ),
      );
      setEligiblePurchases(
        submittedPurchases.filter((purchase) =>
          isDemoSolutionPublished(purchase.productId, purchase.examSet || "A", purchase.version),
        ),
      );
      setLoading(false);
    };

    refresh();
    window.addEventListener("storage", refresh);
    window.addEventListener("webb-demo-purchases-updated", refresh);
    window.addEventListener("webb-admin-demo-updated", refresh);
    window.addEventListener(WEBB_ADMIN_MOCK_UPDATED, refresh);

    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("webb-demo-purchases-updated", refresh);
      window.removeEventListener("webb-admin-demo-updated", refresh);
      window.removeEventListener(WEBB_ADMIN_MOCK_UPDATED, refresh);
    };
  }, [reloadKey]);

  return {
    eligiblePurchases,
    managedSolutions,
    solutionsPublished,
    loading,
    error,
    reload: () => setReloadKey((current) => current + 1),
  };
}
