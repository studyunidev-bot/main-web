export type BoundExamSet = Readonly<{ id: string; productId?: string; name?: string }>;
export type BoundExamProduct = Readonly<{ id: string; examSetId?: string }>;

/** Accept either side of the persisted Product/Offer/Exam Set binding. */
export function isProductBoundToExamSet(product: BoundExamProduct | null | undefined, set: BoundExamSet | null | undefined) {
  return Boolean(product && set && (set.productId === product.id || product.examSetId === set.id));
}

/** Resolve a requested set only from persisted rows bound to the selected Product. */
export function resolveBoundExamSetId(
  sets: readonly BoundExamSet[],
  productId: string,
  requestedSetId?: string | null,
) {
  const boundSets = sets.filter((set) => set.productId === productId);
  return boundSets.find((set) => set.id === requestedSetId)?.id ??
    boundSets.find((set) => set.name === "A")?.id ??
    boundSets[0]?.id ??
    "";
}
