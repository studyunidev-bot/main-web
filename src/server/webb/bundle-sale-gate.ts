const BUNDLE_CONTRACT_PENDING = "Bundle composition, pricing, entitlement and version-pin contract is not finalized";

/** Keep multi-Set Offers visible for Admin work, but fail closed on checkout until Bundle rules are implemented. */
export function offerBundleSaleBlockers(setBindingCount: number): string[] {
  return setBindingCount > 1 ? [BUNDLE_CONTRACT_PENDING] : [];
}
