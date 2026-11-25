import { createHash } from "node:crypto";
import { resolveOfferPartIds, sameExamSetParts } from "./exam-set-binding-parts";
import type { Prisma } from "@prisma/client";

const disabledPartPrefix = "exam-part-disabled:v1:";

export function examPartDisabledKey(partId: string) {
  return `${disabledPartPrefix}${partId}`;
}

export async function readDisabledExamPartIds(db: Pick<Prisma.TransactionClient, "webbSystemSetting">, partIds?: readonly string[]) {
  if (partIds?.length === 0) return new Set<string>();
  const settings = await db.webbSystemSetting.findMany({
    where: { settingKey: partIds ? { in: partIds.map(examPartDisabledKey) } : { startsWith: disabledPartPrefix } },
    select: { settingKey: true },
  });
  return new Set(settings.map(({ settingKey }) => settingKey.slice(disabledPartPrefix.length)));
}

export function readOfferPartScope(
  requiredParts: unknown,
  parts: readonly { id: string; code: string }[],
  disabled: ReadonlySet<string>,
) {
  const configured = resolveOfferPartIds(requiredParts, parts);
  const available = configured.filter((partId) => !disabled.has(partId));
  return { configured, available, allDisabled: configured.length > 0 && available.length === 0 };
}

export function offerPartQuote(manifestHash: string, partIds: readonly string[], price: number, payPrice: number) {
  return createHash("sha256").update(JSON.stringify([manifestHash, [...partIds].sort(), price, payPrice])).digest("hex");
}

export function isOrderPartScopeCurrent(
  snapshot: readonly string[],
  configured: readonly string[],
  available: readonly string[],
) {
  return sameExamSetParts(snapshot.length ? snapshot : configured, available);
}

export function requirePurchasedPartIds(
  snapshot: readonly string[] | undefined,
  versionParts: readonly { partId: string }[],
): ReadonlySet<string> | null {
  if (!snapshot?.length) return null;
  const ids = new Set(snapshot);
  if (ids.size !== snapshot.length || snapshot.some((id) => !versionParts.some((part) => part.partId === id))) {
    throw new Error("STUDENT_VERSION_BINDING_INVALID");
  }
  return ids;
}

export function resolveExamPlanPartIds(
  purchasedPartIds: ReadonlySet<string> | null,
  versionParts: readonly { partId: string; partCodeSnapshot: string }[],
  offerRequiredParts: unknown,
) {
  if (purchasedPartIds) return purchasedPartIds;
  return new Set(versionParts.filter((part) => Array.isArray(offerRequiredParts) &&
    (offerRequiredParts.includes(part.partId) || offerRequiredParts.includes(part.partCodeSnapshot))).map((part) => part.partId));
}
