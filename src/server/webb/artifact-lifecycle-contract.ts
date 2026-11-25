export function artifactRetirementDecision(input: { published: boolean; exists: boolean; alreadyRetired: boolean }) {
  if (!input.published || !input.exists) return "deny" as const;
  return input.alreadyRetired ? "replay" as const : "retire" as const;
}

export function canDeliverArtifact(input: { paid: boolean; entitled: boolean; published: boolean; retired: boolean }) {
  return input.paid && input.entitled && input.published && !input.retired;
}
