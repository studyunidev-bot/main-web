export function projectPersistedCatalogAnswers(answers: unknown, questionCount: number): unknown[] {
  return Array.isArray(answers) && answers.length > 0
    ? answers.slice(0, questionCount)
    : [];
}
