export const TRIAL_EXAM_DISPLAY_TITLE_SETTING_KEY = "webb:trial-exam-display-title:v1";
export const TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH = 120;

export function readTrialExamDisplayTitle(value: unknown) {
  const title = typeof value === "string" ? value.trim() : "";
  return title.length <= TRIAL_EXAM_DISPLAY_TITLE_MAX_LENGTH ? title : "";
}

export function getTrialDisplayTitle(offerName: string, setName?: string) {
  // The Trial creation API appends the saved name to the product name.
  return setName && offerName.endsWith(` · ชุด ${setName}`) ? setName : offerName;
}
