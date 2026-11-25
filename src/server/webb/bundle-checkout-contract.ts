import { createHash } from "node:crypto";

type BundleMemberInput = {
  examSetId: string;
  examSetName: string;
  position: number;
  productId: string;
  examVersionId: string;
  manifestHash: string;
  versionBindingStatus: string;
  requiredPartIds?: readonly string[];
};

type BundleInput = {
  offer: { id: string; code: string; name: string; price: unknown; payPrice: unknown; currencyCode: unknown; taxTreatment: unknown };
  members: readonly BundleMemberInput[];
};

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  const row = value as Record<string, unknown>;
  return `{${Object.keys(row).sort().map((key) => `${JSON.stringify(key)}:${canonical(row[key])}`).join(",")}}`;
}

function money(value: unknown): number {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) !== amount * 100) throw new Error("WEBB_BUNDLE_AMOUNT_INVALID");
  return amount;
}

export function buildWebbBundleSnapshot(input: BundleInput) {
  const offer = input.offer;
  if (!offer.id || !offer.code || !offer.name || typeof offer.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(offer.currencyCode) || (offer.taxTreatment !== "INCLUDED" && offer.taxTreatment !== "EXCLUDED")) {
    throw new Error("WEBB_BUNDLE_CONTRACT_INCOMPLETE");
  }
  if (input.members.length < 2) throw new Error("WEBB_BUNDLE_MEMBERS_INVALID");
  const members = [...input.members].sort((left, right) => left.position - right.position || left.examSetId.localeCompare(right.examSetId));
  if (members.some((member, index) => !member.examSetId || !member.examSetName || !member.productId ||
    !member.examVersionId || !member.manifestHash || member.versionBindingStatus !== "KNOWN" ||
    (member.requiredPartIds !== undefined && (!member.requiredPartIds.length ||
      member.requiredPartIds.some((id) => typeof id !== "string" || !id) ||
      new Set(member.requiredPartIds).size !== member.requiredPartIds.length)) ||
    !Number.isInteger(member.position) || member.position !== index) ||
    new Set(members.map((member) => member.examSetId)).size !== members.length) {
    throw new Error("WEBB_BUNDLE_MEMBERS_INVALID");
  }
  const snapshot = {
    schemaVersion: 1 as const,
    offerId: offer.id,
    offerCode: offer.code,
    offerName: offer.name,
    baseAmount: money(offer.price),
    chargedAmount: money(offer.payPrice),
    currencyCode: offer.currencyCode,
    taxTreatment: offer.taxTreatment,
    members: members.map(({ examSetId, examSetName, position, productId, examVersionId, manifestHash, requiredPartIds }) =>
      ({ examSetId, examSetName, position, productId, examVersionId, manifestHash,
        ...(requiredPartIds ? { requiredPartIds: [...requiredPartIds].sort() } : {}),
      })),
  };
  const compositionHash = createHash("sha256").update(canonical(snapshot)).digest("hex");
  return { ...snapshot, compositionHash };
}

export function verifyWebbBundleSnapshot(value: unknown): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  if (row.schemaVersion !== 1 || typeof row.compositionHash !== "string" || !Array.isArray(row.members)) return false;
  try {
    const rebuilt = buildWebbBundleSnapshot({
      offer: {
        id: String(row.offerId ?? ""), code: String(row.offerCode ?? ""), name: String(row.offerName ?? ""),
        price: row.baseAmount, payPrice: row.chargedAmount, currencyCode: row.currencyCode, taxTreatment: row.taxTreatment,
      },
      members: row.members.map((member) => {
        if (!member || typeof member !== "object" || Array.isArray(member)) throw new Error("WEBB_BUNDLE_MEMBERS_INVALID");
        const item = member as Record<string, unknown>;
        return {
          examSetId: String(item.examSetId ?? ""), examSetName: String(item.examSetName ?? ""),
          position: Number(item.position), productId: String(item.productId ?? ""),
          examVersionId: String(item.examVersionId ?? ""), manifestHash: String(item.manifestHash ?? ""),
          versionBindingStatus: "KNOWN",
          ...(Object.hasOwn(item, "requiredPartIds") ? {
            requiredPartIds: Array.isArray(item.requiredPartIds) ? item.requiredPartIds : [],
          } : {}),
        };
      }),
    });
    return rebuilt.compositionHash === row.compositionHash && canonical(rebuilt) === canonical(row);
  } catch {
    return false;
  }
}
