export type ReviewLifecycleState =
  | "DRAFT"
  | "SUBMITTED_FOR_REVIEW"
  | "APPROVED"
  | "CHANGES_REQUESTED"
  | "PUBLISHED"
  | "RETIRED";

export type ReviewLifecycleAction = "submit" | "approve" | "request-changes" | "return-to-draft" | "edit" | "publish";

const transitions: Record<ReviewLifecycleState, Partial<Record<ReviewLifecycleAction, ReviewLifecycleState>>> = {
  DRAFT: { submit: "SUBMITTED_FOR_REVIEW" },
  SUBMITTED_FOR_REVIEW: { approve: "APPROVED", "request-changes": "CHANGES_REQUESTED" },
  APPROVED: { edit: "DRAFT", publish: "PUBLISHED" },
  CHANGES_REQUESTED: { "return-to-draft": "DRAFT" },
  PUBLISHED: {},
  RETIRED: {},
};

export function nextReviewLifecycleState(
  state: ReviewLifecycleState,
  action: ReviewLifecycleAction,
): ReviewLifecycleState {
  const next = transitions[state][action];
  if (!next) throw new TypeError(`Invalid Review Lifecycle transition: ${state} -> ${action}`);
  return next;
}

export function resolveReviewLifecycleState(
  versionStatus: "DRAFT" | "IN_REVIEW" | "PUBLISHED" | "RETIRED",
  latestDecision: string | null,
  reviewEvidenceMatches: boolean,
): ReviewLifecycleState {
  if (versionStatus === "PUBLISHED") return "PUBLISHED";
  if (versionStatus === "IN_REVIEW") {
    return latestDecision?.toUpperCase() === "APPROVED" && reviewEvidenceMatches
      ? "APPROVED"
      : "SUBMITTED_FOR_REVIEW";
  }
  if (versionStatus === "RETIRED") return "RETIRED";
  return "DRAFT";
}
