export function assertReviewerSeparated(contentAuthorIds: readonly string[], reviewerId: string) {
  if (!contentAuthorIds.length) throw new TypeError("Draft content has no recorded author; revise it before Review");
  if (contentAuthorIds.includes(reviewerId)) throw new TypeError("Content authors cannot review their own Draft Version");
}
