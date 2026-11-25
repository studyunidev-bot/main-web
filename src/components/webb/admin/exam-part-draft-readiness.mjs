/** Report why a saved part cannot yet be published. */
export function assessPartAnswers(settings) {
  const answers = settings.answers || [];
  const missing = Array.from({ length: settings.questionCount }, (_, index) => {
    const answer = answers[index];
    return !answer || !answer.value.trim() || !Number.isFinite(answer.score) || answer.score <= 0
      ? settings.questionStart + index : null;
  }).filter((number) => number !== null);
  if (!missing.length) return null;
  const ranges = [];
  for (const number of missing) {
    const last = ranges[ranges.length - 1];
    if (last && number === last[1] + 1) last[1] = number;
    else ranges.push([number, number]);
  }
  const labels = ranges.map(([start, end]) => start === end ? `${start}` : `${start}–${end}`);
  const displayed = labels.slice(0, 5).join(', ');
  return `ยังขาดเฉลย ${missing.length} ข้อ (ข้อ ${displayed}${labels.length > 5 ? ', …' : ''})`;
}

/** Choose the readiness message for the selected part without naming other parts. */
export function partReadinessReason(issues, partId) {
  const matching = partId ? issues.filter((issue) => issue.partId === partId) : issues;
  return matching.map((issue) => issue.message).join('; ') ||
    (partId && issues.length ? 'เฉลยพาร์ทนี้ครบแล้ว' : '');
}
