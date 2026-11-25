export const SUBJECT_CATALOG_FAMILY_CODES = ["TPAT", "ALEVEL", "NETSAT"];
const MAIN_EXAM_FAMILY_CODES = ["TGAT", ...SUBJECT_CATALOG_FAMILY_CODES];

export function selectMainExamFamilies<Family extends { code?: string }>(families: readonly Family[]): Family[] {
  return MAIN_EXAM_FAMILY_CODES.flatMap((code) => {
    const family = families.find((item) => item.code?.toUpperCase() === code);
    return family ? [family] : [];
  });
}
