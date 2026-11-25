import { resolveOfferPartIds, sameExamSetParts } from "./exam-set-binding-parts";

type SetOffer = {
  offerId: string;
  setCount: number;
  status: string;
  requiredParts: unknown;
  boundToVersion: boolean;
};

export function resolveSetOfferPayPrice(price: number, configuredPayPrice: number | null) {
  return configuredPayPrice ?? price + Math.ceil(price * 0.1);
}

export function selectPrimarySetOffer(
  offers: readonly SetOffer[],
  parts: readonly { id: string; code: string }[],
): { state: "selected"; offerId: string } | { state: "missing" | "ambiguous" } {
  const existing = offers.filter((offer) => offer.status !== "RETIRED");
  if (!existing.length) return { state: "missing" };

  const dedicated = existing.filter((offer) => offer.setCount === 1);
  const partIds = parts.map((part) => part.id);
  const bound = dedicated.filter((offer) => offer.boundToVersion);
  const candidates = bound.length ? bound : dedicated;
  const full = candidates.filter((offer) => sameExamSetParts(resolveOfferPartIds(offer.requiredParts, parts), partIds));
  const chosen = candidates.length === 1 ? candidates[0] : full.length === 1 ? full[0] : null;
  return chosen ? { state: "selected", offerId: chosen.offerId } : { state: "ambiguous" };
}

/** Use the same paid Offer for central settings, public catalog, and content publication. */
export function selectContentSaveBindings<T extends {
  offerId: string;
  examVersionId: string | null;
  versionBindingStatus: string;
  offer: { status: string; requiredParts: unknown; _count: { examSets: number }; product: { isTrial: boolean } };
}>(rows: readonly T[], parts: readonly { id: string; code: string }[]) {
  const primary = selectPrimarySetOffer(rows.filter((row) => !row.offer.product.isTrial).map((row) => ({
    offerId: row.offerId,
    setCount: row.offer._count.examSets,
    status: row.offer.status,
    requiredParts: row.offer.requiredParts,
    boundToVersion: row.examVersionId !== null && row.versionBindingStatus === "KNOWN",
  })), parts);
  return {
    ambiguous: primary.state === "ambiguous",
    bindings: primary.state === "selected"
      ? rows.filter((row) => row.offerId === primary.offerId && row.offer.status === "ACTIVE")
      : [],
  };
}
