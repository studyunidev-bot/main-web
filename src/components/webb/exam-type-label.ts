export function formatExamTypeLabel(parts: readonly {
  choiceCount?: number | null;
  responseMode?: string | null;
}[] = []) {
  const choiceCounts = [...new Set(parts.map((part) => part.choiceCount)
    .filter((count): count is number => typeof count === "number" && count > 0))].sort((a, b) => a - b);
  const modes = new Set(parts.map((part) => part.responseMode));
  return [
    choiceCounts.length ? `ปรนัย ${choiceCounts.join("-")} ตัวเลือก` : "",
    modes.has("multiple") || modes.has("multiple-choice") ? "หลายคำตอบ" : "",
    modes.has("linked") || modes.has("pair") ? "คำตอบสัมพันธ์กัน" : "",
    modes.has("numeric") || modes.has("short-text") ? "กรอกคำตอบ" : "",
  ].filter(Boolean).join(" / ") || "—";
}
