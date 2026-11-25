import { z } from "zod";

export const answerSlotInput = z.object({
  slotKey: z.string().trim().min(1),
  ordinal: z.number().int().positive(),
  responseType: z.enum(["single", "multiple", "linked"]),
}).strict();

export function parseAnswerSlotInput(value: unknown) {
  const parsed = answerSlotInput.safeParse(value);
  if (!parsed.success) throw new TypeError("Answer Slot requires a key, positive ordinal, and supported response type");
  return parsed.data;
}
