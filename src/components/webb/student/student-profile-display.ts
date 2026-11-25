import { maskCitizenId } from "./result-model";

export function displayStudentCitizenId(citizenId: string | undefined, masked: boolean): string {
  if (!citizenId?.trim()) return "";
  return masked ? maskCitizenId(citizenId) : citizenId;
}
