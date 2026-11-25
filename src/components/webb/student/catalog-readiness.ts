import type { CatalogFamily, CatalogOffer, CatalogPartSettings, CatalogSet } from "../webb-exam-catalog-data";

export type CatalogOfferState = {
  familyStatus?: string;
  offerStatus?: string;
  catalogOfferFound?: boolean;
};

export type OfferReadinessInput = {
  productSaleOpen: boolean;
  offerSaleOpen: boolean;
  globalSalesOpen: boolean;
  productPublished: boolean;
  examSetAvailable: boolean;
  version: string;
  price: number;
  requiredParts: {
    id: string;
    published: boolean;
    questionCount: number;
    examQuestionCount: number;
    answerKeys: { value: string; valid: boolean }[];
    scoringRules: { valid: boolean }[];
    answerKeyReviewed: boolean;
  }[];
  hasSuppliedExam: boolean;
  learnerSolutionPublished?: boolean;
  existingEntitlement?: boolean;
  additionalBlockers?: string[];
};

export type OfferReadiness = {
  purchasable: boolean;
  productSaleStatus: boolean;
  offerSaleStatus: boolean;
  globalSalesStatus: boolean;
  productOfferSaleStatus: boolean;
  examContentReadiness: boolean;
  answerKeyReadiness: boolean;
  scoringReadiness: boolean;
  learnerSolutionPublished: boolean;
  existingEntitlement: boolean;
  reasons: string[];
};

/** Central sale policy. Solution publication and existing entitlements do not gate new sales. */
export function evaluateOfferReadiness(input: OfferReadinessInput): OfferReadiness {
  const reasons = [...(input.additionalBlockers || [])];
  const productOfferSaleStatus = input.productSaleOpen && input.offerSaleOpen && input.globalSalesOpen;
  if (!input.productSaleOpen) reasons.push("Product ปิดขาย");
  if (!input.offerSaleOpen) reasons.push("Offer ปิดขายหรือไม่ได้อยู่ในสถานะเปิดขาย");
  if (!input.globalSalesOpen) reasons.push("ระบบปิดการขายทั้งหมด");
  if (!input.productPublished) reasons.push("Product ยังไม่เผยแพร่");
  if (!input.examSetAvailable || !input.hasSuppliedExam) reasons.push("ไม่มีชุดสอบและ Version ที่ใช้งานได้");
  if (!input.version.trim()) reasons.push("ไม่พบ Version ของข้อสอบ");
  if (!Number.isFinite(input.price) || input.price <= 0) reasons.push("ราคาไม่ถูกต้อง");
  if (!input.requiredParts.length) reasons.push("Offer ยังไม่กำหนด Part ที่ครอบคลุม");
  for (const part of input.requiredParts) {
    if (!part.published) reasons.push(`${part.id}: เนื้อหายังไม่เผยแพร่`);
    if (part.questionCount <= 0 || part.examQuestionCount !== part.questionCount) reasons.push(`${part.id}: จำนวนข้อสอบไม่ครบ`);
  }
  const answerKeyReadiness = input.requiredParts.length > 0 && input.requiredParts.every((part) =>
    part.answerKeys.length === part.questionCount && part.answerKeys.every((row) => row.value.trim() && row.valid) && part.answerKeyReviewed,
  );
  const scoringReady = input.requiredParts.length > 0 && input.requiredParts.every((part) =>
    part.scoringRules.length === part.questionCount && part.scoringRules.every((rule) => rule.valid),
  );
  if (!answerKeyReadiness) reasons.push("Answer Key ยังไม่ครบ ไม่ถูกต้อง หรือยังไม่ได้ตรวจ");
  if (!scoringReady) reasons.push("Scoring Rules ยังไม่ครบหรือไม่ถูกต้อง");
  const examContentReadiness = input.productPublished && input.examSetAvailable && input.hasSuppliedExam &&
    Boolean(input.version.trim()) && input.requiredParts.length > 0 &&
    input.requiredParts.every((part) => part.published && part.questionCount > 0 && part.examQuestionCount === part.questionCount);
  return {
    purchasable: reasons.length === 0,
    productSaleStatus: input.productSaleOpen,
    offerSaleStatus: input.offerSaleOpen,
    globalSalesStatus: input.globalSalesOpen,
    productOfferSaleStatus,
    examContentReadiness,
    answerKeyReadiness,
    scoringReadiness: scoringReady,
    learnerSolutionPublished: Boolean(input.learnerSolutionPublished),
    existingEntitlement: Boolean(input.existingEntitlement),
    reasons: [...new Set(reasons)],
  };
}

export type OfferRuntimeState = {
  productSaleOpen: boolean;
  globalSalesOpen: boolean;
  productPublished: boolean;
  version: string;
  examSetId?: string;
  productPrice?: number;
  productPayPrice?: number;
  hasSuppliedExam: boolean;
  examSections: { id: string; title: string; questionCount: number; answerIndexStart: number; choiceCount: number; examPdf: string }[];
  partAssessments?: Record<string, { answerKeys: { value: string; valid: boolean }[]; scoringRules: { valid: boolean }[]; answerKeyReviewed: boolean }>;
  learnerSolutionPublished?: boolean;
};

/** Resolves the Admin-authored Offer/Set/Part relationships for Student and Order creation. */
export function evaluateCatalogOffer(
  families: CatalogFamily[],
  productId: string,
  examSet: string,
  runtime: OfferRuntimeState,
): { offer?: CatalogOffer; set?: CatalogSet; examSetId?: string; catalogSetId?: string; version?: string; readiness: OfferReadiness } {
  const family = families.find((row) => {
    const sets = row.flow === "set-first" ? row.sets : row.subjects.flatMap((subject) => subject.sets);
    return sets.some((set) => (set.id === examSet || set.name === examSet) && set.offers.some((offer) => (offer.productId || offer.id) === productId));
  });
  const sets = family ? (family.flow === "set-first" ? family.sets : family.subjects.flatMap((subject) => subject.sets)) : [];
  const set = sets.find((row) => (row.id === examSet || row.name === examSet) && row.offers.some((offer) => (offer.productId || offer.id) === productId));
  const offer = set?.offers.find((row) => (row.productId || row.id) === productId);
  const partNames = offer?.parts || [];
  const requiredParts = partNames.map((name) => {
    const settings = findPartSettings(set, name);
    const section = runtime.examSections.find((row) => normalize(row.title) === normalize(name));
    const assessment = section ? runtime.partAssessments?.[section.id] : undefined;
    const questionCount = settings?.questionCount || 0;
    const answerKeys = assessment?.answerKeys || [];
    return {
      id: name,
      published: settings?.contentStatus === "เผยแพร่",
      questionCount,
      examQuestionCount: section?.questionCount || 0,
      answerKeys,
      scoringRules: assessment?.scoringRules || [],
      answerKeyReviewed: assessment?.answerKeyReviewed || false,
    };
  });
  const reasons = [] as string[];
  if (!family || !set || !offer || !runtime.examSetId) reasons.push("ไม่พบความสัมพันธ์ Product/Offer/Exam Set ใน Catalog");
  if (offer && !Number.isFinite(offer.price) || (offer && offer.price <= 0)) reasons.push("ราคา Offer ไม่ถูกต้อง");
  if (offer && runtime.productPrice !== offer.price) reasons.push("ราคา Product ไม่ตรงกับ Offer");
  if (offer && runtime.productPayPrice !== (offer.payPrice ?? offer.price)) reasons.push("ราคาชำระ Product ไม่ตรงกับ Offer");
  const readiness = evaluateOfferReadiness({
    productSaleOpen: runtime.productSaleOpen,
    offerSaleOpen: Boolean(family && family.status === "open" && offer?.status === "open"),
    globalSalesOpen: runtime.globalSalesOpen,
    productPublished: runtime.productPublished,
    examSetAvailable: Boolean(set && runtime.examSetId && runtime.hasSuppliedExam),
    version: runtime.version,
    price: offer?.price || 0,
    requiredParts,
    hasSuppliedExam: runtime.hasSuppliedExam,
    learnerSolutionPublished: runtime.learnerSolutionPublished,
    additionalBlockers: reasons,
  });
  return { offer, set, examSetId: runtime.examSetId, catalogSetId: set?.id, version: runtime.version || undefined, readiness };
}

function normalize(value: string) { return value.trim().toLocaleLowerCase().replace(/\s+/g, " "); }

function findPartSettings(set: CatalogSet | undefined, name: string): CatalogPartSettings | undefined {
  if (!set) return undefined;
  const key = Object.keys(set.partSettings || {}).find((part) => normalize(part) === normalize(name));
  return key ? set.partSettings?.[key] : undefined;
}

/** Find the configured offer by stable product and set identity. */
export function findCatalogOfferState(
  families: CatalogFamily[],
  productId: string,
  examSet: string,
): CatalogOfferState {
  for (const family of families) {
    const sets = family.flow === "set-first"
      ? family.sets
      : family.subjects.flatMap((subject) => subject.sets);
    const set = sets.find(
      (item) => (item.id === examSet || item.name === examSet) &&
        item.offers.some((offer) => (offer.productId || offer.id) === productId),
    );
    const offer = set?.offers.find((item) => (item.productId || item.id) === productId);
    if (offer) return { familyStatus: family.status, offerStatus: offer.status, catalogOfferFound: true };
  }
  return { catalogOfferFound: false };
}

/** One rule for new purchases. It never changes access already granted to a buyer. */
export function isOfferReadyForSale(
  state: CatalogOfferState & {
    globalSalesOpen: boolean;
    productEnabled: boolean;
    contentPublished: boolean;
    hasSuppliedExam: boolean;
  },
): boolean {
  return state.familyStatus === "open" &&
    state.offerStatus === "open" &&
    state.catalogOfferFound !== false &&
    state.globalSalesOpen &&
    state.productEnabled &&
    state.contentPublished &&
    state.hasSuppliedExam;
}
