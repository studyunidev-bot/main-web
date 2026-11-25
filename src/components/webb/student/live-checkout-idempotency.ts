export type WebbCheckoutAttempt = Readonly<{ itemKey: string; idempotencyKey: string }>;

export function retainWebbCheckoutAttempt(
  current: WebbCheckoutAttempt | null,
  item: Readonly<{ offerId: string; examSetId: string; quote?: string }>,
  createKey: () => string,
): WebbCheckoutAttempt {
  const itemKey = JSON.stringify([item.offerId.trim(), item.examSetId.trim(), item.quote]);
  if (current?.itemKey === itemKey) return current;
  return { itemKey, idempotencyKey: createKey() };
}
