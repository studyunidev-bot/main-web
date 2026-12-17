export const WEBB_TITLE_TEMPLATE = "STUDYUI MOCK EXAM | %s";

export function formatWebbTitle(pageTitle: string) {
  return WEBB_TITLE_TEMPLATE.replace("%s", () => pageTitle);
}
