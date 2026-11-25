import { productComponents, type DemoPurchase } from "../demo-store";
import type { DemoMockAttempt } from "../webb-admin-mock-store";
import type {
  CatalogFamily,
  CatalogOffer,
  CatalogPartSettings,
  CatalogSet,
  CatalogSubject,
} from "../webb-exam-catalog-data";
import { getTutorsForCategory } from "../webb-tutors";
import type { OfferModalState } from "../WebBOfferModal";
import {
  getTgatDefaultChoiceCount,
  makeId,
  type PartModalState,
} from "./catalog-view-model";

export function getOfferClosureBlockers(
  offer: CatalogOffer,
  examSet: string,
  allPurchases: DemoPurchase[],
  allAttempts: DemoMockAttempt[],
) {
  const offerComponents = new Set([
    ...productComponents(offer.productId || offer.id),
    ...offer.parts.flatMap((part) => {
      const code = part.match(/^TGAT([123])\b/i)?.[0];
      return code ? [code.toLowerCase()] : [];
    }),
  ]);
  const matchesOffer = (productOrName: string) => {
    const partCode = productOrName.match(/\bTGAT([123])\b/i)?.[0].toLowerCase();
    const components = new Set([
      ...productComponents(productOrName),
      ...(partCode ? [partCode] : []),
    ]);
    return [...components].some((component) => offerComponents.has(component));
  };
  const sameSet = (value?: string) =>
    (value || "A").toLocaleUpperCase() === examSet.toLocaleUpperCase();
  const purchases = allPurchases.filter(
    (purchase) =>
      purchase.paymentStatus !== "refunded" &&
      purchase.examStatus !== "submitted" &&
      sameSet(purchase.examSet) &&
      matchesOffer(purchase.productId),
  );
  const attempts = allAttempts.filter(
    (attempt) =>
      attempt.status === "กำลังสอบ" &&
      sameSet(attempt.product.match(/ชุด\s+([A-D])/i)?.[1]) &&
      matchesOffer(attempt.product),
  );
  return { purchases, attempts };
}

export function alertOfferCannotClose(
  offer: CatalogOffer,
  examSet: string,
  allPurchases: DemoPurchase[],
  allAttempts: DemoMockAttempt[],
) {
  const blockers = getOfferClosureBlockers(offer, examSet, allPurchases, allAttempts);
  if (!blockers.purchases.length && !blockers.attempts.length) return false;
  const details = [
    blockers.attempts.length ? `กำลังสอบ ${blockers.attempts.length} คน` : "",
    blockers.purchases.length ? `ซื้อสิทธิ์แล้วแต่ยังสอบไม่เสร็จ ${blockers.purchases.length} สิทธิ์` : "",
  ].filter(Boolean).join(" และ ");
  window.alert(
    `ไม่สามารถปิดการขาย ${offer.name} ชุด ${examSet} ได้ เนื่องจากมี${details} กรุณารอให้สอบเสร็จก่อน`,
  );
  return true;
}

export function createPartModalState({
  mode,
  part,
  selected,
  selectedSubject,
  selectedSet,
}: {
  mode: PartModalState["mode"];
  part?: string;
  selected: CatalogFamily | undefined;
  selectedSubject: CatalogSubject | undefined;
  selectedSet: CatalogSet | undefined;
}): PartModalState {
  const settings = part ? selectedSet?.partSettings?.[part] : undefined;
  const tutorPartId = part?.match(/^TGAT([123])\b/i)?.[1];
  const tutorKind = selected?.id === "alevel" ? "a-level" : selected?.id || "tgat";
  const tutors = part ? getTutorsForCategory(tutorKind) : [];
  const normalizeTitle = (value: string) => value
    .toLowerCase()
    .replace(/^a-?level\s*/i, "")
    .replace(/[^a-z0-9\u0E00-\u0E7F]/g, "");
  const normalizedPart = part ? normalizeTitle(part) : "";
  const tutorDraft = part
    ? tutors.find((tutor) => tutor.id === (tutorPartId ? `tgat${tutorPartId}` : "")) ||
      tutors.find((tutor) => normalizeTitle(tutor.title) === normalizedPart)
    : undefined;
  return {
    mode,
    part,
    name: part || "",
    questionCount: settings?.questionCount?.toString() || "",
    durationMinutes: settings?.durationMinutes?.toString() || "",
    choiceCount:
      settings?.choiceCount === undefined
        ? ""
        : String(
            Math.max(
              settings.choiceCount,
              getTgatDefaultChoiceCount(part),
            ),
          ),
    scoreMaximum: settings?.scoreMaximum?.toString() || "",
    examFileName: settings?.examFileName || "",
    answerFileName: settings?.answerFileName || "",
    answers: (settings?.answers || []).map((answer) => ({
      value: answer.value,
      score: String(answer.score),
    })),
    contentStatus: settings?.contentStatus || "Draft",
    ...(tutorDraft ? { tutorDraft: { ...tutorDraft, bullets: [...tutorDraft.bullets] } } : {}),
    ...(part ? { tutorId: tutorDraft?.id || (tutorPartId ? `tgat${tutorPartId}` : `${selected?.id || "category"}-${selectedSubject?.id || "set"}-${normalizedPart}`) } : {}),
  };
}

export function validatePartModalState(
  partModal: PartModalState,
  selected: CatalogFamily | undefined,
  selectedSet: CatalogSet,
): { ok: true; name: string; settings: CatalogPartSettings } | { ok: false; nextModal: PartModalState } {
  const name =
    partModal.mode === "manage"
      ? partModal.part || ""
      : partModal.name.trim();
  if (!name)
    return { ok: false, nextModal: { ...partModal, error: "กรอกชื่อพาร์ทก่อนบันทึก" } };
  if (partModal.mode === "edit" && !partModal.tutorDraft?.tutor.trim())
    return { ok: false, nextModal: { ...partModal, error: "กรอกชื่อติวเตอร์ประจำรายการก่อนบันทึก" } };
  if (
    partModal.mode !== "manage" &&
    selectedSet.parts.some(
      (part) =>
        part !== partModal.part &&
        part.toLocaleLowerCase() === name.toLocaleLowerCase(),
    )
  )
    return { ok: false, nextModal: { ...partModal, error: "มีพาร์ทชื่อนี้แล้ว" } };
  const numericFields = [
    partModal.questionCount,
    partModal.durationMinutes,
    partModal.choiceCount,
    partModal.scoreMaximum,
  ];
  if (
    numericFields.some(
      (value) =>
        value.trim() &&
        (!Number.isInteger(Number(value)) || Number(value) < 1),
    )
  ) {
    return {
      ok: false,
      nextModal: {
        ...partModal,
        error:
          "จำนวนข้อ เวลา ตัวเลือก และคะแนน ต้องเป็นจำนวนเต็มมากกว่า 0 หรือเว้นว่างไว้",
      },
    };
  }
  if (
    partModal.choiceCount.trim() &&
    selected?.id === "tgat" &&
    (Number(partModal.choiceCount) <
      getTgatDefaultChoiceCount(partModal.part) ||
      Number(partModal.choiceCount) > 10)
  ) {
    return {
      ok: false,
      nextModal: {
        ...partModal,
        choiceCount: String(getTgatDefaultChoiceCount(partModal.part)),
        error: `จำนวนตัวเลือกต้องไม่น้อยกว่า ${getTgatDefaultChoiceCount(partModal.part)} และไม่เกิน 10 ตัวเลือก`,
      },
    };
  }
  if (
    partModal.answers.some(
      (answer) =>
        !answer.score.trim() ||
        !Number.isFinite(Number(answer.score)) ||
        Number(answer.score) < 0,
    )
  ) {
    return {
      ok: false,
      nextModal: {
        ...partModal,
        error: "คะแนนของเฉลยรายข้อต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป",
      },
    };
  }
  const settings: CatalogPartSettings = {
    ...(partModal.questionCount.trim()
      ? { questionCount: Number(partModal.questionCount) }
      : {}),
    ...(partModal.durationMinutes.trim()
      ? { durationMinutes: Number(partModal.durationMinutes) }
      : {}),
    ...(partModal.choiceCount.trim()
      ? { choiceCount: Number(partModal.choiceCount) }
      : {}),
    ...(partModal.scoreMaximum.trim()
      ? { scoreMaximum: Number(partModal.scoreMaximum) }
      : {}),
    examFileName: partModal.examFileName.trim(),
    answerFileName: partModal.answerFileName.trim(),
    contentStatus: partModal.contentStatus,
    answers: partModal.answers.map((answer) => ({
      value: answer.value.trim(),
      score: Number(answer.score),
    })),
  };
  return { ok: true, name, settings };
}

export function validateOfferModalState({
  offerModal,
  selected,
  selectedSet,
  allPurchases,
  allAttempts,
}: {
  offerModal: OfferModalState;
  selected: CatalogFamily | undefined;
  selectedSet: CatalogSet;
  allPurchases: DemoPurchase[];
  allAttempts: DemoMockAttempt[];
}): { ok: true; offer: CatalogOffer } | { ok: false; nextModal: OfferModalState } {
  const name = offerModal.name.trim();
  const price = Number(offerModal.price);
  const payPrice = Number(offerModal.payPrice);
  if (!name)
    return {
      ok: false,
      nextModal: { ...offerModal, error: "กรอกชื่อแพ็กเกตก่อนบันทึก" },
    };
  if (!offerModal.price.trim() || !Number.isInteger(price) || price < 0)
    return {
      ok: false,
      nextModal: { ...offerModal, error: "กรอกราคาเป็นจำนวนเต็มตั้งแต่ 0 บาท" },
    };
  if (
    !offerModal.payPrice.trim() ||
    !Number.isInteger(payPrice) ||
    payPrice < 0
  )
    return {
      ok: false,
      nextModal: { ...offerModal, error: "กรอกยอดเรียกเก็บเป็นจำนวนเต็มตั้งแต่ 0 บาท" },
    };
  if (
    selectedSet.offers.some(
      (offer) =>
        offer.id !== offerModal.id &&
        offer.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
    )
  )
    return {
      ok: false,
      nextModal: { ...offerModal, error: "มีแพ็กเกตชื่อนี้ในชุดแล้ว" },
    };
  const id = offerModal.id || makeId("offer");
  const productId =
    offerModal.productId ||
    (selected?.id === "tgat"
      ? `tgat-custom-${id.replace(/[^a-z0-9-]/gi, "-").toLowerCase()}`
      : undefined);
  const offer: CatalogOffer = {
    id,
    ...(productId ? { productId } : {}),
    name,
    price,
    payPrice,
    status: offerModal.status,
    parts: offerModal.parts.filter((part) =>
      selectedSet.parts.includes(part),
    ),
  };
  const currentOffer = selectedSet.offers.find((item) => item.id === id);
  if (
    currentOffer?.status === "open" &&
    offer.status === "draft" &&
    alertOfferCannotClose(currentOffer, selectedSet.name, allPurchases, allAttempts)
  ) {
    return {
      ok: false,
      nextModal: {
        ...offerModal,
        error: "ยังปิดการขายไม่ได้ เนื่องจากมีสิทธิ์สอบที่ยังไม่เสร็จ",
      },
    };
  }
  return { ok: true, offer };
}

