import { createHash } from "node:crypto";

export type WebbOrderItemKey = Readonly<{ offerId: string; examSetId: string }>;

export function normalizeWebbOrderItems(items: readonly WebbOrderItemKey[]): WebbOrderItemKey[] {
  return items.map(({ offerId, examSetId }) => ({ offerId: offerId.trim(), examSetId: examSetId.trim() }));
}

export function webbOrderRefForIdempotency(studentId: string, key: string): string {
  const digest = createHash("sha256").update(studentId).update("\0").update(key).digest("hex").toUpperCase();
  return `DO-2570-${digest.slice(0, 8)}`;
}

export function webbOrderItemsMatch(
  persistedItems: readonly { offerId: string | null; examSetId: string | null }[],
  requestedItems: readonly WebbOrderItemKey[],
): boolean {
  if (persistedItems.length !== requestedItems.length) return false;
  const canonicalize = (items: readonly { offerId: string | null; examSetId: string | null }[]) =>
    items.map((item) => `${item.offerId ?? ""}\0${item.examSetId ?? ""}`).sort();
  const persisted = canonicalize(persistedItems);
  const requested = canonicalize(requestedItems);
  return persisted.every((item, index) => item === requested[index]);
}

export function inspectWebbOrderIdempotency(
  existingOrder: { items: readonly { offerId: string | null; examSetId: string | null }[] } | null,
  requestedItems: readonly WebbOrderItemKey[],
): "new" | "replay" | "conflict" {
  if (!existingOrder) return "new";
  return webbOrderItemsMatch(existingOrder.items, requestedItems) ? "replay" : "conflict";
}

export function isSerializationConflict(error: unknown) {
  if (typeof error !== "object" || error === null) return false;
  if ("code" in error && error.code === "P2034") return true;

  const cause = error instanceof Error ? error.cause : undefined;
  return error instanceof Error && error.name === "DriverAdapterError" &&
    typeof cause === "object" && cause !== null && "kind" in cause && cause.kind === "TransactionWriteConflict";
}

export async function retryWebbOrderTransaction<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (!isSerializationConflict(error) || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 25));
    }
  }
}
