import type { WebbTrialOffering } from "../webb-client-api";

export function trialOfferingKey(productId: string, set: string) {
  return `${productId}\0${set}`;
}

export function trialRoomOfferings(offerings: readonly WebbTrialOffering[], activeKey: string | null = null) {
  return offerings.filter((offering) =>
    trialOfferingKey(offering.productId, offering.set) === activeKey ||
    (offering.questionCount > 0 && offering.parts.every((part) => (part.questionCount ?? 0) > 0)),
  );
}
