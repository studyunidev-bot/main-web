import type { SetManagementTab } from "./catalog-view-model";

const catalogTabs: SetManagementTab[] = [
  "overview", "content", "offers", "access", "results", "solutions",
];

export function parseCatalogManagementTab(value: string | null | undefined): SetManagementTab | null {
  return catalogTabs.find((tab) => tab === value) || null;
}

export function catalogManagementTabHref(
  familyId: string,
  setId: string,
  tab: SetManagementTab,
): string {
  const params = new URLSearchParams({ tab });
  return `/webb/admin/exam-catalog/${encodeURIComponent(familyId)}/${encodeURIComponent(setId)}?${params}`;
}
