export function parseRegistrationStep(search: string): number | null {
  const value = Number(new URLSearchParams(search).get("step"));
  return Number.isInteger(value) && value >= 1 && value <= 5 ? value : null;
}
