export type AdminCatalogWrite = {
  identity: { productId: string; offerId: string; examSetId: string };
  product: { code: string; name: string; description: string; isTrial: boolean; isOnSale: boolean; isPublished: false };
  offer: { code: string; name: string; description: string; price: number; payPrice: number; status: "ACTIVE" | "INACTIVE"; requiredParts: string[] };
  examSet: { code: string; name: string; legacyVersionLabel: string; familyId: string | null; subjectId: string | null; position: number };
  binding: { examVersionId: null; versionBindingStatus: "LEGACY_UNKNOWN"; position: number };
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export function parseAdminCatalogWrite(value: unknown): AdminCatalogWrite {
  if (!isRecord(value)) throw new TypeError("Catalog entry must be an object");
  const id = value.id;
  const offerId = value.offerId ?? `${String(id)}:offer`;
  const examSetId = value.examSetId ?? `${String(id)}:A`;
  const name = value.name;
  const parts = value.parts;
  const price = value.price;
  const payPrice = value.payPrice;
  const status = value.status;
  const trial = value.trial;
  const productOnSale = value.productOnSale;
  const version = value.version;
  const requiredPartIdsValue = value.requiredPartIds;
  const familyId = value.familyId;
  const subjectId = value.subjectId;
  const position = value.position ?? 0;
  const offerPosition = value.offerPosition ?? 0;
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(id)) throw new TypeError("Invalid WebB product ID");
  if (typeof offerId !== "string" || offerId.length > 128 || typeof examSetId !== "string" || examSetId.length > 128) throw new TypeError("Invalid WebB catalog relation ID");
  if (typeof name !== "string" || !name.trim() || name.length > 160) throw new TypeError("Invalid product name");
  if (typeof parts !== "string" || parts.length > 240) throw new TypeError("Invalid required parts");
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) throw new TypeError("Invalid offer price");
  if (typeof payPrice !== "number" || !Number.isFinite(payPrice) || payPrice < 0) throw new TypeError("Invalid charged price");
  if (status !== "เปิดขาย" && status !== "ปิดขาย") throw new TypeError("Invalid offer sale status");
  if (typeof trial !== "boolean") throw new TypeError("Invalid product type");
  if (productOnSale !== undefined && typeof productOnSale !== "boolean") throw new TypeError("Invalid product sale state");
  if (typeof version !== "string" || version.length > 120) throw new TypeError("Invalid version label");

  const sectionIds = Array.isArray(value.sectionIds) ? value.sectionIds : null;
  const parsedParts = Array.isArray(requiredPartIdsValue)
    ? requiredPartIdsValue
    : sectionIds ?? [...parts.matchAll(/TGAT\s*([123])/gi)].map((match) => `tgat${match[1]}`);
  const isSellable = status === "เปิดขาย" || productOnSale === true;
  if (parsedParts.some((part) => typeof part !== "string" || !part.trim() || part.length > 128) || (!parsedParts.length && isSellable)) {
    throw new TypeError("Required parts must contain persisted Part IDs before sale");
  }
  if (sectionIds && (parts.match(/TGAT\s*([123])/gi)?.length ?? 0) !== new Set(parsedParts as string[]).size) {
    throw new TypeError("Required parts do not match the product parts label");
  }
  if ((familyId !== undefined && familyId !== null && typeof familyId !== "string") ||
      (subjectId !== undefined && subjectId !== null && typeof subjectId !== "string")) throw new TypeError("Invalid catalog hierarchy relation");
  if (familyId && subjectId) throw new TypeError("An Exam Set cannot be linked directly to a Family and through a Subject");
  if (![position, offerPosition].every((order) => Number.isInteger(order) && Number(order) >= 0)) throw new TypeError("Invalid catalog display order");

  const description = typeof value.description === "string" ? value.description.slice(0, 2000) : parts;
  const requiredParts = [...new Set(parsedParts as string[])];
  return {
    identity: { productId: id, offerId, examSetId },
    product: { code: id, name: name.trim(), description, isTrial: trial, isOnSale: productOnSale ?? status === "เปิดขาย", isPublished: false },
    offer: {
      code: `${id}-offer`, name: name.trim(), description, price, payPrice,
      status: status === "เปิดขาย" ? "ACTIVE" : "INACTIVE", requiredParts,
    },
    examSet: { code: id, name: typeof value.examSetName === "string" && value.examSetName.trim() ? value.examSetName.trim().slice(0, 120) : "A", legacyVersionLabel: version, familyId: typeof familyId === "string" ? familyId : null, subjectId: typeof subjectId === "string" ? subjectId : null, position: Number(position) },
    binding: { examVersionId: null, versionBindingStatus: "LEGACY_UNKNOWN", position: Number(offerPosition) },
  };
}
