import type { WebbTrialOffering } from "../webb-client-api";

export function trialOfferingHasPdf(offering: WebbTrialOffering) {
  return Boolean(offering.examPdfUrl || offering.parts.some((part) => part.examPdfUrl));
}

export function trialPdfRoomOfferings(offerings: readonly WebbTrialOffering[], activeSet: string) {
  return offerings.filter((offering) => offering.set === activeSet || trialOfferingHasPdf(offering));
}
