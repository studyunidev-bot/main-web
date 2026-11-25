type RecordValue = Record<string, unknown>;

function record(value: unknown): RecordValue | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : null;
}

function amount(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function projectAdminBundleOffer(value: unknown) {
  const offer = record(value);
  const product = record(offer?.product);
  if (!offer || !product || !Array.isArray(offer.examSets)) throw new Error("WEBB_BUNDLE_INVALID");
  if (offer.examSets.length < 2) return null;
  if (typeof offer.id !== "string" || typeof offer.code !== "string" || typeof offer.name !== "string" ||
    typeof product.id !== "string" || typeof product.code !== "string" || typeof product.name !== "string") {
    throw new Error("WEBB_BUNDLE_INVALID");
  }

  const blockers = ["Bundle sale remains disabled until composition, price, entitlement and Version-pin contracts are approved"];
  const offerPrice = amount(offer.price);
  const offerPayPrice = amount(offer.payPrice);
  if (offerPrice === null || offerPrice <= 0 || offerPayPrice === null || offerPayPrice <= 0) {
    blockers.push("Bundle Offer requires explicit positive price and payPrice values");
  }
  if (product.isActive !== true || product.isPublished !== true || product.isOnSale !== true || offer.status !== "ACTIVE") {
    blockers.push("Product and Offer must be active, published and on sale");
  }

  const members = offer.examSets.map((raw) => {
    const binding = record(raw);
    const examSet = record(binding?.examSet);
    const version = record(binding?.examVersion);
    if (!binding || !examSet || typeof examSet.id !== "string" || typeof examSet.name !== "string" ||
      typeof binding.position !== "number" || !Number.isInteger(binding.position)) throw new Error("WEBB_BUNDLE_INVALID");
    const pinned = binding.versionBindingStatus === "KNOWN" && typeof version?.id === "string" &&
      version.examSetId === examSet.id && typeof version.revision === "number" && version.status === "PUBLISHED" &&
      typeof version.manifestHash === "string" && version.manifestHash.length > 0;
    if (examSet.isActive !== true) blockers.push(`Set ${examSet.id} is not active`);
    if (!pinned) blockers.push(`Set ${examSet.id} has no exact pinned published Version`);
    return {
      examSetId: examSet.id,
      examSetName: examSet.name,
      position: binding.position,
      isActive: examSet.isActive === true,
      versionBindingStatus: typeof binding.versionBindingStatus === "string" ? binding.versionBindingStatus : "UNKNOWN",
      examVersionId: pinned ? version!.id as string : null,
      examVersionRevision: pinned ? version!.revision as number : null,
      manifestHash: pinned ? version!.manifestHash as string : null,
      versionStatus: typeof version?.status === "string" ? version.status : "UNBOUND",
    };
  }).sort((left, right) => left.position - right.position || left.examSetId.localeCompare(right.examSetId));

  return {
    offerId: offer.id,
    offerCode: offer.code,
    offerName: offer.name,
    offerStatus: typeof offer.status === "string" ? offer.status : "UNKNOWN",
    offerPrice,
    offerPayPrice,
    priceBasis: "OFFER_FIELDS_UNCONFIRMED" as const,
    product: {
      id: product.id,
      code: product.code,
      name: product.name,
      isActive: product.isActive === true,
      isPublished: product.isPublished === true,
      isOnSale: product.isOnSale === true,
    },
    members,
    saleStatus: "BLOCKED" as const,
    blockers: [...new Set(blockers)],
  };
}
