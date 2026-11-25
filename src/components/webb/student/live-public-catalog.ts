export type LivePublicCatalogEntry = Readonly<{
  productId: string;
  productName: string;
  offerId: string;
  offerName: string;
  quote?: string;
  hasClosedParts?: boolean;
  isPrimary?: boolean;
  description: string;
  examSetId: string;
  examSetName: string;
  examVersionId?: string;
  familyCode: string | null;
  examSetPosition: number;
  parts: ReadonlyArray<Readonly<{ id: string; title: string }>>;
  durationMinutes?: number | null;
  questionCount?: number | null;
  price: number;
  payPrice: number;
  visibility: "AVAILABLE" | "COMING_SOON";
  offerSaleOpen: boolean;
  purchasable: boolean;
  reasons: string[];
}>;

export type LiveCatalogOrderAttempt = Readonly<{ selectionKey: string; idempotencyKey: string }>;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function parseLivePublicCatalog(payload: unknown): LivePublicCatalogEntry[] {
  const envelope = record(payload);
  if (envelope.ok !== true || !Array.isArray(envelope.data)) throw new Error("WebB Live catalog response is invalid");

  return envelope.data.map((value): LivePublicCatalogEntry => {
    const row = record(value);
    const product = record(row.product);
    const offer = record(row.offer);
    const examSet = record(row.examSet);
    const readiness = record(row.readiness);
    const version = record(row.examVersion);
    const parts = Array.isArray(examSet.parts) ? examSet.parts.map(record) : [];
    const reasons = readiness.reasons;
    if (typeof product.id !== "string" || typeof product.name !== "string" ||
      typeof offer.id !== "string" || typeof offer.name !== "string" ||
      typeof examSet.id !== "string" || typeof examSet.name !== "string" ||
      typeof offer.price !== "number" || !Number.isFinite(offer.price) || offer.price < 0 ||
      typeof offer.payPrice !== "number" || !Number.isFinite(offer.payPrice) || offer.payPrice < 0 ||
      (row.visibility !== "AVAILABLE" && row.visibility !== "COMING_SOON") ||
      typeof readiness.offerSaleStatus !== "boolean" || typeof readiness.purchasable !== "boolean" || !Array.isArray(reasons) ||
      !reasons.every((reason) => typeof reason === "string")) {
      throw new Error("WebB Live catalog response is invalid");
    }
    const durationMinutes = typeof examSet.durationMinutes === "number" && examSet.durationMinutes > 0 ? examSet.durationMinutes : null;
    const questionCount = typeof examSet.questionCount === "number" && examSet.questionCount > 0 ? examSet.questionCount : null;
    return {
      productId: product.id,
      productName: product.name,
      offerId: offer.id,
      offerName: offer.name,
      ...(typeof offer.quote === "string" ? { quote: offer.quote } : {}),
      ...(offer.hasClosedParts === true ? { hasClosedParts: true } : {}),
      ...(typeof offer.isPrimary === "boolean" ? { isPrimary: offer.isPrimary } : {}),
      description: typeof offer.description === "string" ? offer.description.trim() : "",
      examSetId: examSet.id,
      examSetName: examSet.name,
      ...(typeof version.id === "string" ? { examVersionId: version.id } : {}),
      familyCode: typeof examSet.familyCode === "string" ? examSet.familyCode : null,
      examSetPosition: typeof examSet.position === "number" && Number.isFinite(examSet.position) ? examSet.position : Number.MAX_SAFE_INTEGER,
      parts: parts.flatMap((part) => typeof part.id === "string" && typeof part.title === "string" && (!Array.isArray(offer.requiredParts) || offer.requiredParts.includes(part.id))
        ? [{ id: part.id, title: part.title }]
        : []),
      durationMinutes,
      questionCount,
      price: offer.price,
      payPrice: offer.payPrice,
      visibility: row.visibility,
      offerSaleOpen: readiness.offerSaleStatus,
      purchasable: readiness.purchasable,
      reasons,
    };
  });
}

export function retainLiveCatalogOrderAttempt(
  current: LiveCatalogOrderAttempt | null,
  items: ReadonlyArray<Readonly<{ offerId: string; examSetId: string; quote?: string }>>,
  createKey: () => string,
): LiveCatalogOrderAttempt {
  const normalized = items.map(({ offerId, examSetId, quote }) => [offerId.trim(), examSetId.trim(), quote] as const)
    .sort(([offerA, setA], [offerB, setB]) => offerA.localeCompare(offerB) || setA.localeCompare(setB));
  const selectionKey = JSON.stringify(normalized);
  if (current?.selectionKey === selectionKey) return current;
  return { selectionKey, idempotencyKey: createKey() };
}
