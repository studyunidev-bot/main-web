import { readWebbPaymentOrder, type LiveWebbPaymentOrder } from "./live-payment-order.ts";

export type PurchasableWebbOffer = Readonly<{
  productId: string;
  examVersionId?: string;
  offerId: string;
  examSetId: string;
  productName: string;
  offerName: string;
  quote?: string;
  partTitles?: string[];
  setName: string;
  price: number;
  payPrice: number;
}>;

export type RecoverableWebbOrder = LiveWebbPaymentOrder;

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** Read only the server's readiness decision; never infer Live availability from local fixtures. */
export function selectPurchasableWebbOffers(payload: unknown, productId: string, set?: string): PurchasableWebbOffer[] {
  const envelope = record(payload);
  if (envelope.ok !== true || !Array.isArray(envelope.data)) throw new Error("WebB Live catalog response is invalid");
  const result: PurchasableWebbOffer[] = [];
  for (const value of envelope.data) {
    const row = record(value);
    const product = record(row.product);
    if (!matchesProductKey(product, productId)) continue;
    const offer = record(row.offer);
    const examSet = record(row.examSet);
    if (set && examSet.id !== set && examSet.name !== set) continue;
    const readiness = record(row.readiness);
    if (typeof product.id !== "string" || typeof product.name !== "string" || typeof offer.id !== "string" || typeof offer.name !== "string" ||
      typeof examSet.id !== "string" || typeof examSet.name !== "string" || typeof readiness.purchasable !== "boolean" ||
      typeof offer.price !== "number" || !Number.isFinite(offer.price) || offer.price < 0 ||
      typeof offer.payPrice !== "number" || !Number.isFinite(offer.payPrice) || offer.payPrice <= 0) {
      throw new Error("WebB Live catalog response is invalid");
    }
    if (readiness.purchasable) result.push({
      productId: product.id,
      examVersionId: typeof record(row.examVersion).id === "string" ? String(record(row.examVersion).id) : undefined,
      offerId: offer.id,
      examSetId: examSet.id,
      productName: product.name,
      offerName: offer.name,
      ...(typeof offer.quote === "string" ? { quote: offer.quote } : {}),
      ...(Array.isArray(examSet.parts) && Array.isArray(offer.requiredParts) ? {
        partTitles: examSet.parts.map(record).flatMap((part) =>
          typeof part.title === "string" && (offer.requiredParts as unknown[]).includes(part.id) ? [part.title] : []),
      } : {}),
      setName: examSet.name,
      price: offer.price,
      payPrice: offer.payPrice,
    });
  }
  return result;
}

function matchesProductKey(product: Record<string, unknown>, productId: string) {
  const id = typeof product.id === "string" ? product.id : "";
  const code = typeof product.code === "string" ? product.code.toLowerCase() : "";
  const requested = productId.toLowerCase();
  return id === productId || code === requested || code.startsWith(`${requested}-`);
}

export function matchingLiveProductIds(payload: unknown, productId: string): string[] {
  const envelope = record(payload);
  if (envelope.ok !== true || !Array.isArray(envelope.data)) throw new Error("WebB Live catalog response is invalid");
  return [...new Set(envelope.data.map((value) => record(record(value).product))
    .filter((product) => matchesProductKey(product, productId))
    .map((product) => product.id)
    .filter((id): id is string => typeof id === "string"))];
}

/** Select a server-owned pending Order for reload recovery; never inspect browser business storage. */
export function selectRecoverableWebbOrder(payload: unknown, productIds: readonly string[], examSetIds?: readonly string[]): RecoverableWebbOrder | null {
  const envelope = record(payload);
  if (envelope.ok !== true || !Array.isArray(envelope.data)) throw new Error("WebB Live Orders response is invalid");
  const order = envelope.data.find((value) => {
    const row = record(value);
    return row.status === "PENDING" && Array.isArray(row.items) && row.items.some((item) => matchesOrderItem(item, productIds, examSetIds));
  });
  if (!order) return null;
  return readWebbPaymentOrder(order, payload);
}

/** Return the latest server-owned Order for display, including terminal states that can be retried as a new Order. */
export function selectLatestWebbOrder(payload: unknown, productIds: readonly string[], examSetIds?: readonly string[]): RecoverableWebbOrder | null {
  const envelope = record(payload);
  if (envelope.ok !== true || !Array.isArray(envelope.data)) throw new Error("WebB Live Orders response is invalid");
  const order = envelope.data.find((value) => {
    const row = record(value);
    return Array.isArray(row.items) && row.items.some((item) => matchesOrderItem(item, productIds, examSetIds));
  });
  if (!order) return null;
  return readWebbPaymentOrder(order, payload);
}

function matchesOrderItem(value: unknown, productIds: readonly string[], examSetIds?: readonly string[]) {
  const item = record(value);
  return productIds.includes(String(item.productId)) && (!examSetIds || examSetIds.includes(String(item.examSetId)) || examSetIds.includes(String(item.setId)));
}

export function readWebbOrderByRef(payload: unknown, orderRef: string): RecoverableWebbOrder | null {
  const envelope = record(payload);
  if (envelope.ok !== true || !Array.isArray(envelope.data)) throw new Error("WebB Live Orders response is invalid");
  const value = envelope.data.find((item) => record(item).orderRef === orderRef);
  if (!value) return null;
  return readWebbPaymentOrder(value, payload);
}

