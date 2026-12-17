/**
 * Webb Admin API Client
 * Connects Webb Admin operations to /api/webb/admin endpoints with graceful mock fallback.
 */
import type { DemoExamPart, DemoExamSet, DemoProduct } from "./admin-domain-types";
import { isWebbLiveMode } from "../webb-runtime-mode.ts";
import { buildAdminAuditUrl, mapAdminAuditResponse, type AdminAuditQuery } from "./audit-api-contract.ts";
import { buildAdminResultsUrl, mapAdminResultsResponse, type AdminResultsQuery } from "./admin-results-api.ts";
import type { AdminExamPartSettings } from "./admin-exam-part-settings-contract.ts";
import type { WebBHomeSettings } from "../webb-home-settings-contract";
import type { WebBBrandingSettings, WebBSocialSettings } from "../webb-social-settings-contract";
import { ADMIN_UPLOAD_CHUNK_BYTES } from "./admin-upload-size";
import { MAX_EXAM_ARTIFACT_BYTES } from "../exam-artifact-core.mjs";
import { safeRandomUUID } from "@/lib/safe-uuid";
import { SOLUTION_VIDEO_PART_BYTES, SOLUTION_VIDEO_UPLOAD_TTL_MS } from "../solution-video-upload-contract";

export const isLiveWebbAdmin = isWebbLiveMode;

class WebbAdminRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

function handleAdminApiFailure(error: unknown, operation: string): null {
  if (isLiveWebbAdmin()) throw error;
  console.warn(`[Webb Admin API] ${operation} fallback to mock:`, error);
  return null;
}

export async function webbAdminRequest<T = unknown>(url: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(url, { ...init, credentials: "same-origin", cache: "no-store" });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.ok) throw new WebbAdminRequestError(result?.error || "WebB Admin request failed", response.status);
  return result as T;
}

async function sendUploadChunks(path: string, params: URLSearchParams, blob: Blob) {
  for (let offset = 0; offset < blob.size; offset += ADMIN_UPLOAD_CHUNK_BYTES) {
    params.set("index", String(offset / ADMIN_UPLOAD_CHUNK_BYTES));
    await webbAdminRequest(`${path}?${params}`, {
      method: "PUT", body: blob.slice(offset, offset + ADMIN_UPLOAD_CHUNK_BYTES),
    });
  }
}

async function patchCatalogImage<T>(path: string, payload: unknown) {
  const body = JSON.stringify(payload);
  const blob = new Blob([body]);
  const headers = { "Content-Type": "application/json" };
  if (blob.size <= ADMIN_UPLOAD_CHUNK_BYTES) return webbAdminRequest<T>(path, { method: "PATCH", headers, body });
  const uploadId = safeRandomUUID();
  await sendUploadChunks(path, new URLSearchParams({ uploadId, byteLength: String(blob.size) }), blob);
  return webbAdminRequest<T>(path, {
    method: "PATCH", headers, body: JSON.stringify({ uploadId, byteLength: blob.size }),
  });
}

export async function reviewAdminExamVersionApi(
  examVersionId: string,
  action: "submit" | "approve" | "request-changes",
  reviewedQuestionIds?: readonly string[],
  reason?: string,
) {
  return webbAdminRequest<{ ok: true; data: { id: string; status: string; reviewState: string; replayed?: boolean } }>(
    `/api/webb/admin/exam-versions/${encodeURIComponent(examVersionId)}/review`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...(reviewedQuestionIds ? { reviewedQuestionIds } : {}), ...(reason ? { reason } : {}) }),
    },
  );
}

export async function uploadAdminExamArtifactApi(file: File, examVersionId: string, partId: string) {
  const form = new FormData();
  form.set("file", file);
  form.set("examVersionId", examVersionId);
  form.set("partId", partId);
  const result = await webbAdminRequest<{ ok: true; data: { artifact: import("../student/exam-version-contract").ExamArtifactRef; examVersionId: string; partId: string } }>(
    "/api/webb/admin/exam-artifacts",
    { method: "POST", body: form },
  );
  return result.data.artifact;
}

export async function fetchAdminCatalogApi(examSetId?: string) {
  const query = examSetId ? `?${new URLSearchParams({ examSetId })}` : "";
  return webbAdminRequest<{ ok: true; data: { products: DemoProduct[]; examSets: DemoExamSet[] } }>(`/api/webb/admin/catalog${query}`);
}

type AdminTrialSettings = { displayTitle: string; durationMinutes: number; warningMinutes: number };

export async function fetchAdminTrialSettingsApi() {
  return webbAdminRequest<{ ok: true; data: AdminTrialSettings }>("/api/webb/admin/trial-exams/duration");
}

export async function updateAdminTrialSettingsApi(settings: AdminTrialSettings) {
  return webbAdminRequest<{ ok: true; data: AdminTrialSettings }>("/api/webb/admin/trial-exams/duration", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
}

export type AdminExamPartTutor = {
  id: string;
  title: string;
  tutor: string;
  image: string;
  bullets: string[];
  education: string;
  experience: string;
};

export async function fetchAdminExamPartTutorApi(examSetId: string, partId: string) {
  const params = new URLSearchParams({ examSetId, partId });
  return webbAdminRequest<{ ok: true; data: AdminExamPartTutor | null }>(`/api/webb/admin/exam-part-tutors?${params}`);
}

export async function saveAdminExamPartTutorApi(examSetId: string, partId: string, profile: AdminExamPartTutor) {
  return patchCatalogImage<{ ok: true; data: AdminExamPartTutor }>("/api/webb/admin/exam-part-tutors", { examSetId, partId, profile });
}

export type AdminStudentsQuery = {
  q?: string;
  scope?: "dashboard";
  education?: string;
  status?: "ใช้งาน" | "ระงับ" | "ลบข้อมูลแล้ว";
  entitlement?: "มีสิทธิ์สอบ" | "ไม่มีสิทธิ์สอบ";
  page?: number;
  limit?: number;
};

export async function fetchAdminStudentsApi(query: AdminStudentsQuery = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const search = params.size ? `?${params.toString()}` : "";
  return webbAdminRequest<{
    ok: true;
    data: import("./admin-types").DemoStudent[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }>(`/api/webb/admin/students${search}`);
}

export async function downloadAdminApplicantsCsv(query: string) {
  const params = new URLSearchParams({ scope: "dashboard", format: "csv", q: query });
  await downloadAdminCsv(`/api/webb/admin/students?${params}`, "webb-dashboard.csv", "ส่งออกข้อมูลผู้สมัครไม่สำเร็จ");
}

export function createAdminStudentsApi(request = webbAdminRequest) {
  return {
    create(profile: unknown, initialPassword: string) {
      return request<{ ok: true; data: import("./admin-types").DemoStudent }>("/api/webb/admin/students", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profile, initialPassword }),
      });
    },
    update(id: string, profile: unknown) {
      return request<{ ok: true; data: import("./admin-types").DemoStudent }>("/api/webb/admin/students", {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, profile }),
      });
    },
    delete(id: string) {
      return request<{ ok: true; data: { id: string } }>("/api/webb/admin/students", {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
    },
  };
}

const adminStudentsApi = createAdminStudentsApi();

export async function createAdminStudentApi(profile: unknown, initialPassword: string) {
  return adminStudentsApi.create(profile, initialPassword);
}

export async function updateAdminStudentApi(id: string, profile: unknown) {
  return adminStudentsApi.update(id, profile);
}

export async function deleteAdminStudentApi(id: string) {
  return adminStudentsApi.delete(id);
}

export type AdminTaxonomyEntity = "family" | "group" | "subject" | "officialExamBlueprints";
export type AdminTaxonomyNode = {
  id: string; code: string; name: string; description: string | null; position: number;
  visibility: "DRAFT" | "COMING_SOON" | "AVAILABLE" | "HIDDEN" | "RETIRED";
  homeSubtitle?: string | null; homeCoverImage?: string | null;
  familyId?: string; subjectGroupId?: string | null; rootSubjectId?: string;
  _count?: { examSets: number };
  groups?: AdminTaxonomyNode[]; subjects?: AdminTaxonomyNode[];
};

export async function fetchAdminTaxonomyApi(familyId?: string) {
  const query = familyId ? `?${new URLSearchParams({ familyId })}` : "";
  return webbAdminRequest<{ ok: true; data: AdminTaxonomyNode[] }>(`/api/webb/admin/taxonomy${query}`);
}

export async function updateAdminSubjectDetailsApi(id: string, data: { code?: string; name?: string; durationMinutes?: number; questionCount?: number }) {
  return webbAdminRequest<{ ok: true; data: AdminTaxonomyNode }>("/api/webb/admin/taxonomy", {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entity: "subjectName", id, data }),
  });
}

export async function setAdminSubjectVisibilityApi(id: string, visibility: "HIDDEN" | "DRAFT") {
  return webbAdminRequest<{ ok: true; data: AdminTaxonomyNode }>("/api/webb/admin/taxonomy", {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entity: "subjectVisibility", id, data: { visibility } }),
  });
}

export async function deleteAdminSubjectApi(familyId: string, subjectId: string) {
  const query = new URLSearchParams({ familyId, subjectId });
  return webbAdminRequest<{ ok: true; data: { id: string } }>(`/api/webb/admin/taxonomy?${query}`, { method: "DELETE" });
}

export type AdminSubjectDuration = { subjectId: string; name: string; durationMinutes: number | null; questionCount: number | null };

export async function fetchAdminSubjectDurationsApi(familyId: string) {
  return webbAdminRequest<{ data: AdminSubjectDuration[] }>(`/api/webb/admin/exam-duration?${new URLSearchParams({ familyId })}`);
}

export async function saveAdminFamilyContentApi(input: {
  id: string;
  code: string;
  name: string;
  description: string;
  position: number;
  visibility?: AdminTaxonomyNode["visibility"];
  homeSubtitle: string;
  homeCoverImage: string | null;
  purchaseDisplay?: { durationMinutes?: number; questionCount: number };
  alevelDurationMinutes?: number;
}) {
  return patchCatalogImage<{ ok: true; data: AdminTaxonomyNode }>("/api/webb/admin/taxonomy", {
    entity: "family", id: input.id, data: {
      code: input.code, name: input.name, description: input.description,
      position: input.position, visibility: input.visibility,
      homeSubtitle: input.homeSubtitle, homeCoverImage: input.homeCoverImage,
      ...(input.purchaseDisplay ? { purchaseDisplay: input.purchaseDisplay } : {}),
      ...(input.alevelDurationMinutes !== undefined ? { alevelDurationMinutes: input.alevelDurationMinutes } : {}),
    },
  });
}

export async function publishAdminTgatFamilyApi(id: string) {
  return webbAdminRequest<{ ok: true; data: { id: string; visibility: "AVAILABLE" } }>("/api/webb/admin/taxonomy", {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entity: "familyPublication", id, data: {} }),
  });
}

export async function saveAdminTaxonomyApi(input: { entity: AdminTaxonomyEntity; id?: string; data: Record<string, unknown> }) {
  return webbAdminRequest<{ ok: true; data: AdminTaxonomyNode }>("/api/webb/admin/taxonomy", {
    method: input.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entity: input.entity, ...(input.id ? { id: input.id } : {}), data: input.data }),
  });
}

export async function seedOfficialExamTaxonomyApi() {
  return webbAdminRequest<{ ok: true; data: { families: number; groups: number; subjects: number } }>("/api/webb/admin/taxonomy", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ entity: "officialExamBlueprints", data: {} }),
  });
}

export type AdminWebbSettings = {
  sales?: { openSales: boolean };
  social?: Partial<WebBSocialSettings>;
  branding?: WebBBrandingSettings;
  homePage?: WebBHomeSettings;
};

export type WebbSalesRuntime = { paymentDemoEnabled?: boolean; serverEnabled: boolean; open: boolean };

export async function fetchAdminSettingsApi() {
  return webbAdminRequest<{ ok: true; data: AdminWebbSettings; salesRuntime?: WebbSalesRuntime }>("/api/webb/admin/settings");
}

export async function saveAdminSettingsApi<Key extends keyof AdminWebbSettings>(key: Key, value: NonNullable<AdminWebbSettings[Key]>) {
  return webbAdminRequest<{ ok: true; data: unknown }>("/api/webb/admin/settings", {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key, value }),
  });
}

export async function fetchAdminAuditApi(query: AdminAuditQuery) {
  const response = await webbAdminRequest<unknown>(buildAdminAuditUrl(query));
  return mapAdminAuditResponse<import("./admin-domain-types").DemoLog>(response);
}

export async function fetchAdminResultsApi(query: AdminResultsQuery) {
  const response = await webbAdminRequest<unknown>(buildAdminResultsUrl(query));
  return mapAdminResultsResponse(response);
}

export type AdminResultsRankingRow = {
  resultId: string;
  studentId: string;
  name: string;
  education: string | null;
  province: string | null;
  score: number;
  rankPosition: number;
  rankTotal: number;
};

export async function fetchAdminResultsRankingApi(examVersionId: string) {
  const params = new URLSearchParams({ examVersionId });
  return webbAdminRequest<{ ok: true; data: AdminResultsRankingRow[]; suppressed: boolean }>(
    `/api/webb/admin/results/ranking?${params.toString()}`,
  );
}

export async function publishAdminResultsApi(examVersionId: string, isPublished: boolean) {
  return webbAdminRequest<{ ok: true; data: { examVersionId: string; isPublished: boolean; updated: number } }>(
    "/api/webb/admin/results", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ examVersionId, isPublished }),
    },
  );
}

export async function createAdminCatalogEntryApi(entry: unknown) {
  return webbAdminRequest<{ ok: true; data: { products: DemoProduct[]; examSets: DemoExamSet[] } }>("/api/webb/admin/catalog", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(entry),
  });
}

type AdminTrialExamSource =
  | { kind: "template"; setId: string }
  | { kind: "family" | "subject"; id: string; parts: { code: string; title: string }[] };
export type AdminTrialExamCreateInput =
  | { productId: string; sourceSetId: string; name: string }
  | { requestId: string; name: string; source?: AdminTrialExamSource };
export type AdminTrialExamStatusChange = "ACTIVE" | "INACTIVE" | "RETIRED" | "RESTORE";

export type AdminCreatedTrialExam = {
  productId: string; offerId: string; examSetId: string; name: string;
  parts: { id: string; code: string; title: string }[];
};

export async function createAdminTrialExamApi(input: AdminTrialExamCreateInput) {
  return webbAdminRequest<{ ok: true; data: AdminCreatedTrialExam }>("/api/webb/admin/trial-exams", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
}

export async function setAdminTrialExamStatusApi(offerId: string, status: AdminTrialExamStatusChange, examSetId?: string) {
  return webbAdminRequest<{ ok: true; data: { id: string; status: "ACTIVE" | "INACTIVE" | "RETIRED" } }>(
    `/api/webb/admin/trial-exams/${encodeURIComponent(offerId)}/status`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status, examSetId }) },
  );
}

export async function readAdminTrialExamDeletionApi(offerId: string, examSetId: string) {
  return webbAdminRequest<{ ok: true; data: { action: "delete" | "archive" | "deactivate" | "blocked"; reason: string } }>(
    `/api/webb/admin/trial-exams/${encodeURIComponent(offerId)}?${new URLSearchParams({ examSetId })}`,
  );
}

export async function deleteAdminTrialExamApi(offerId: string, examSetId: string) {
  return webbAdminRequest<{ ok: true }>(`/api/webb/admin/trial-exams/${encodeURIComponent(offerId)}`, {
    method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ examSetId }),
  });
}

export const trialExamRenamedEvent = "webb-admin-trial-exam-renamed";
export type RenamedTrialExam = { id: string; name: string };

export async function renameAdminTrialExamApi(offerId: string, name: string) {
  return webbAdminRequest<{ ok: true; data: RenamedTrialExam }>(
    `/api/webb/admin/trial-exams/${encodeURIComponent(offerId)}`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) },
  );
}

export async function updateAdminCatalogEntryApi(entry: unknown) {
  return webbAdminRequest<{ ok: true }>("/api/webb/admin/catalog", {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(entry),
  });
}

export async function deleteAdminCatalogEntryApi(input: { productId: string; offerId: string; examSetId: string }) {
  return webbAdminRequest<{ ok: true; data: typeof input }>("/api/webb/admin/catalog", {
    method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
}

export type AdminCreatedExamSet = Pick<DemoExamSet, "id" | "name" | "familyId" | "subjectId" | "position"> & {
  code: string;
  isActive?: boolean;
  durationMinutes?: number | null;
};

export async function createAdminExamSetApi(input: {
  name: string;
  familyId?: string;
  subjectId?: string;
  durationMinutes?: number;
  isActive?: boolean;
}) {
  return webbAdminRequest<{ ok: true; data: AdminCreatedExamSet }>("/api/webb/admin/exam-sets", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
}

export async function updateAdminExamSetApi(examSetId: string, input: {
  name?: string;
  isActive?: boolean;
  durationMinutes?: number;
}) {
  return webbAdminRequest<{ ok: true; data: AdminCreatedExamSet }>(`/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function deleteAdminExamSetApi(examSetId: string) {
  return webbAdminRequest<{ ok: true; data: { id: string } }>(`/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}`, {
    method: "DELETE",
  });
}

export async function fetchAdminExamPartsApi(examSetId: string) {
  const result = await webbAdminRequest<{ ok: true; data: DemoExamPart[] }>(
    `/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}/parts`,
  );
  return result.data;
}

export type AdminExamPartControls = {
  partId: string;
  deletionBlockedReason: string | null;
  enabled: boolean;
  dependentOffers: { id: string; name: string }[];
};

export async function fetchAdminExamPartControlsApi(examSetId: string) {
  const result = await webbAdminRequest<{ ok: true; data: AdminExamPartControls[] }>(
    `/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}/parts?deletion=1`,
  );
  return result.data;
}

export async function setAdminExamPartAvailabilityApi(examSetId: string, partId: string, enabled: boolean, expectedOfferIds: string[]) {
  const result = await webbAdminRequest<{ ok: true; data: { partId: string; enabled: boolean } }>(
    `/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}/parts`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partId, enabled, expectedOfferIds }) },
  );
  return result.data;
}

export async function fetchAdminExamPartSettingsApi(examSetId: string, partId: string) {
  const query = new URLSearchParams({ examSetId, partId });
  const result = await webbAdminRequest<{ ok: true; data: AdminExamPartSettings | null }>(
    `/api/webb/admin/exam-part-settings?${query.toString()}`,
  );
  return result.data;
}

export async function fetchAdminExamPartDraftStatusApi(examSetId: string, partId: string) {
  const query = new URLSearchParams({ examSetId, partId });
  const result = await webbAdminRequest<{ ok: true; isDraft?: boolean }>(`/api/webb/admin/exam-part-settings?${query.toString()}`);
  return Boolean(result.isDraft);
}

export async function fetchAdminExamContentStatusApi(examSetId: string, partId?: string) {
  const result = await webbAdminRequest<{ ok: true; data: {
    hasDraft: boolean; published: boolean; reason: string; issues: string[];
    partIssues?: { partId: string; message: string }[]; draftPdfUrl: string;
  } }>(
    `/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}/content-save?${new URLSearchParams({ status: "1", ...(partId ? { partId } : {}) })}`,
  );
  return result.data;
}

export async function saveAdminExamPartSettingsApi(examSetId: string, partId: string, settings: AdminExamPartSettings) {
  const result = await webbAdminRequest<{ ok: true; data: AdminExamPartSettings }>(
    "/api/webb/admin/exam-part-settings",
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ examSetId, partId, settings }) },
  );
  return result.data;
}

/** One existing Save click: stage its PDF and activate a complete immutable Version. */
export async function saveAndActivateAdminExamContentApi(
  examSetId: string, partId: string, settings: AdminExamPartSettings, pdf?: File | null,
) {
  const path = `/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}/content-save`;
  const { data } = await webbAdminRequest<{
    ok: true;
    data: { activeVersionId?: string; draftOnly?: boolean };
  }>(path);
  const form = new FormData();
  form.set("partId", partId);
  const serializedSettings = JSON.stringify(settings);
  form.set("settings", serializedSettings);
  if (data?.draftOnly === true) form.set("draftOnly", "1");
  else if (typeof data?.activeVersionId === "string") form.set("expectedActiveVersionId", data.activeVersionId);
  else throw new Error("ไม่พบ Version ที่ผูกกับชุดสอบครบทุกพาร์ท");
  if (pdf && pdf.size + new Blob([serializedSettings]).size > ADMIN_UPLOAD_CHUNK_BYTES) {
    if (pdf.type !== "application/pdf") throw new Error("ต้องเลือกไฟล์ PDF");
    if (pdf.size > MAX_EXAM_ARTIFACT_BYTES) throw new Error("PDF ต้องมีขนาดไม่เกิน 50 MiB");
    const uploadId = safeRandomUUID();
    const params = new URLSearchParams({ partId, uploadId, byteLength: String(pdf.size) });
    await sendUploadChunks(path, params, pdf);
    form.set("uploadId", uploadId);
    form.set("pdfName", pdf.name);
    form.set("byteLength", String(pdf.size));
  } else if (pdf) form.set("pdf", pdf);
  const result = await webbAdminRequest<{ ok: true; data: { state: "draft"; reason: string; partReason: string; pdfDiscarded: boolean } | { state: "published"; versionId: string; revision: number; counts: Record<string, number> } }>(
    path, { method: "POST", body: form },
  );
  return result.data;
}

export async function saveAdminExamPartCategoriesApi(
  examSetId: string,
  partId: string,
  categories: NonNullable<AdminExamPartSettings["categories"]>,
) {
  const result = await webbAdminRequest<{ ok: true; data: AdminExamPartSettings }>(
    "/api/webb/admin/exam-part-settings",
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ examSetId, partId, categories }) },
  );
  return result.data;
}

export type AdminStructuredQuestion = {
  id: string;
  partId: string;
  ordinal: number;
  content:
    | { schemaVersion: 1; prompt: string; responseType: "single" | "multiple" | "linked"; choices: { id: string; text: string }[] }
    | { schemaVersion: 2; prompt: string; blocks: Record<string, unknown>[]; response: Record<string, unknown> };
};

export async function fetchAdminExamQuestionsApi(examVersionId: string) {
  const result = await webbAdminRequest<{ ok: true; data: AdminStructuredQuestion[] }>(
    `/api/webb/admin/exam-versions/${encodeURIComponent(examVersionId)}/questions`,
  );
  return result.data;
}

export async function saveAdminExamQuestionsApi(examVersionId: string, questions: AdminStructuredQuestion[]) {
  const result = await webbAdminRequest<{ ok: true; data: unknown[] }>(
    `/api/webb/admin/exam-versions/${encodeURIComponent(examVersionId)}/questions`,
    { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ questions }) },
  );
  return result.data;
}

export type AdminAnswerSlot = {
  id: string;
  examVersionId: string;
  partId: string;
  slotKey: string;
  ordinal: number;
  responseType: "single" | "multiple" | "linked";
};

export type AdminAnswerSlotInput = Pick<AdminAnswerSlot, "slotKey" | "ordinal" | "responseType">;

export async function fetchAdminAnswerSlotsApi(examVersionId: string, partId: string) {
  const query = new URLSearchParams({ examVersionId, partId });
  const result = await webbAdminRequest<{ ok: true; data: AdminAnswerSlot[] }>(`/api/webb/admin/exam-answer-slots?${query}`);
  return result.data;
}

export async function createAdminAnswerSlotApi(examVersionId: string, partId: string, input: AdminAnswerSlotInput) {
  const result = await webbAdminRequest<{ ok: true; data: AdminAnswerSlot }>("/api/webb/admin/exam-answer-slots", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ examVersionId, partId, ...input }),
  });
  return result.data;
}

export async function updateAdminAnswerSlotApi(id: string, examVersionId: string, partId: string, input: AdminAnswerSlotInput) {
  const result = await webbAdminRequest<{ ok: true; data: AdminAnswerSlot }>("/api/webb/admin/exam-answer-slots", {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, examVersionId, partId, ...input }),
  });
  return result.data;
}

export async function deleteAdminAnswerSlotApi(id: string, examVersionId: string, partId: string) {
  return webbAdminRequest<{ ok: true }>("/api/webb/admin/exam-answer-slots", {
    method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, examVersionId, partId }),
  });
}

export async function deleteAllAdminAnswerSlotsApi(examVersionId: string, partId: string) {
  return webbAdminRequest<{ ok: true; data: { count: number } }>("/api/webb/admin/exam-answer-slots", {
    method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ all: true, examVersionId, partId }),
  });
}

export type AdminStructuredQuestionImport = { schemaVersion: 1; questions: AdminStructuredQuestion[] };

export async function previewAdminQuestionImportApi(examVersionId: string, importPayload: AdminStructuredQuestionImport) {
  return webbAdminRequest<{ ok: true; data: { valid: boolean; rowCount: number; issues: { row: number; code: string }[]; importHash: string } }>(
    `/api/webb/admin/exam-versions/${encodeURIComponent(examVersionId)}/imports`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...importPayload, action: "preview" }) },
  );
}

export async function commitAdminQuestionImportApi(examVersionId: string, importPayload: AdminStructuredQuestionImport, previewHash: string) {
  return webbAdminRequest<{ ok: true; data: { imported: number; questions: unknown[] } }>(
    `/api/webb/admin/exam-versions/${encodeURIComponent(examVersionId)}/imports`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...importPayload, action: "commit", previewHash }) },
  );
}

export async function createAdminExamPartApi(examSetId: string, input: { productId: string; code: string; title: string }) {
  const result = await webbAdminRequest<{ ok: true; data: DemoExamPart }>(
    `/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}/parts`,
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
  );
  return result.data;
}

export async function updateAdminExamPartApi(examSetId: string, input: { partId: string; productId: string; code: string; title: string; position?: number }) {
  const result = await webbAdminRequest<{ ok: true; data: DemoExamPart }>(
    `/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}/parts`,
    { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) },
  );
  return result.data;
}

export async function deleteAdminExamPartApi(examSetId: string, partId: string) {
  return webbAdminRequest<{ ok: true; data: { id: string } }>(
    `/api/webb/admin/exam-sets/${encodeURIComponent(examSetId)}/parts`,
    { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partId }) },
  );
}

export type AdminOrdersQuery = {
  status?: string;
  family?: "TGAT" | "TPAT" | "A-Level" | "NETSAT" | "OTHER";
  q?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
};

export async function fetchAdminOrdersApi(query: AdminOrdersQuery = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "" && value !== "ทั้งหมด") params.set(key, String(value));
  }
  const search = params.size ? `?${params.toString()}` : "";
  const url = `/api/webb/admin/orders${search}`;
  if (isLiveWebbAdmin()) {
    return await webbAdminRequest<{
      ok: true;
      data: import("./admin-types").DemoOrder[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>(url);
  }
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Fetch orders failed");
    return await res.json();
  } catch (err) {
    return handleAdminApiFailure(err, "Orders");
  }
}

export async function downloadAdminOrdersCsv(query: Omit<AdminOrdersQuery, "page" | "limit">, filename = "webb-orders.csv") {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
  await downloadAdminCsv(`/api/webb/admin/orders/export?${params}`, filename, "ส่งออกคำสั่งซื้อไม่สำเร็จ");
}

async function downloadAdminCsv(path: string, filename: string, errorMessage: string) {
  const response = await fetch(path, { credentials: "same-origin", cache: "no-store" });
  if (!response.ok) throw new Error((await response.json().catch(() => null))?.error || errorMessage);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

type AdminPurchase = import("../demo-store").DemoPurchase;
export type AdminEntitlement = AdminPurchase & {
  billCancelled?: boolean;
  canApproveRetry?: boolean;
  canResetRound?: boolean;
  pendingRetries?: { requestRef: string; reason: string; attemptRef?: string; canApprove: boolean }[];
  latestAttempt?: NonNullable<AdminPurchase["latestAttempt"]> & {
    deadlineAt?: string | null;
    completionReason?: string | null;
  };
};

export async function fetchAdminEntitlementsApi(query: { productId?: string; examSetId?: string; catalog?: "1" } = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
  return webbAdminRequest<{ ok: true; data: AdminEntitlement[] }>(
    `/api/webb/admin/entitlements${params.size ? `?${params.toString()}` : ""}`,
  );
}

export async function revokeAdminEntitlementApi(purchaseId: string, note: string) {
  return webbAdminRequest<{ ok: true }>("/api/webb/admin/entitlements/revoke", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purchaseId, note }),
  });
}

export type AdminFinanceState = { count: number; chargedAmount: number; baseAmount: number };
export type AdminFinanceData = {
  from: string | null;
  to: string | null;
  states: Record<string, AdminFinanceState>;
  byDay: { day: string; states: Record<string, AdminFinanceState> }[];
  lifecycle: import("@/server/webb/finance-projection").FinanceLifecycle;
  definition: string;
};

export async function fetchAdminFinanceApi(query: { from?: string; to?: string } = {}) {
  const params = new URLSearchParams();
  if (query.from) params.set("from", query.from);
  if (query.to) params.set("to", query.to);
  const suffix = params.size ? `?${params}` : "";
  return webbAdminRequest<{ ok: true; data: AdminFinanceData }>(`/api/webb/admin/finance${suffix}`);
}

export async function updateAdminOrderApi(orderId: string, status: import("./admin-types").DemoOrder["status"]) {
  return webbAdminRequest<{ ok: true; data: { canonicalId: string; ref: string; status: import("./admin-types").DemoOrder["status"]; replayed: boolean } }>("/api/webb/admin/orders", {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId, status }),
  });
}

export type AdminAttemptsQuery = {
  q?: string;
  status?: string;
  productId?: string;
  examSetId?: string;
  page?: number;
  limit?: number;
};

export async function fetchAdminAttemptsApi(query?: AdminAttemptsQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const search = params.size ? `?${params.toString()}` : "";
  return webbAdminRequest<{
    ok: true;
    data: import("./admin-domain-types").DemoAttempt[];
    statusCounts?: Record<string, number>;
    pagination?: { page: number; pageSize: number; totalItems: number; pageCount: number };
  }>(`/api/webb/admin/attempts${search}`);
}

export type AdminDashboardQuery = { from?: string; to?: string; compareFrom?: string; compareTo?: string };

export type AdminDashboardMetrics = { gmv: number; units: number; sku: number; orders: number };

export type AdminDashboardBucket = AdminDashboardMetrics & { day: string };

export type AdminDashboardData = {
  pendingTickets: number;
  pendingOrders: number;
  heldResults: number;
  report: {
    current: { from: string | null; to: string | null; metrics: AdminDashboardMetrics; buckets: AdminDashboardBucket[] };
    comparison: { from: string; to: string; metrics: AdminDashboardMetrics; buckets: AdminDashboardBucket[] } | null;
  };
};

export async function fetchAdminDashboardApi(query: AdminDashboardQuery = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== "") params.set(key, value);
  }
  const search = params.size ? `?${params.toString()}` : "";
  return webbAdminRequest<{ ok: true; data: AdminDashboardData }>(`/api/webb/admin/dashboard${search}`);
}

export async function updateAdminAttemptApi(attemptId: string) {
  return webbAdminRequest<{ ok: true; data: { replayed: boolean; resultId: string } }>("/api/webb/admin/attempts", {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ attemptId, action: "hide_result" }),
  });
}

export async function updateAdminOrderStatusApi(orderRef: string, status: string, note?: string) {
  try {
    const res = await fetch("/api/webb/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderRef, status, note }),
    });
    if (!res.ok) throw new Error("Update order failed");
    return await res.json();
  } catch (err) {
    return handleAdminApiFailure(err, "Update order");
  }
}

export type AdminApprovalQuery = {
  q?: string;
  examSetId?: string;
  status?: "ทั้งหมด" | "รอตรวจ" | "อนุมัติ" | "ไม่อนุมัติ";
  page?: number;
  limit?: number;
};

export const WEBB_ADMIN_RETRY_REQUESTS_UPDATED = "webb-admin-retry-requests-updated";

export async function fetchAdminApprovalsApi(query: AdminApprovalQuery = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...query, type: "RETRY", status: query.status === "รอตรวจ" ? "PENDING" : query.status === "อนุมัติ" ? "APPROVED" : query.status === "ไม่อนุมัติ" ? "REJECTED" : undefined })) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const search = params.size ? `?${params.toString()}` : "";
  return webbAdminRequest<{ ok: true; data: {
    requestRef: string; reason: string; createdAt: string; status: "PENDING" | "APPROVED" | "REJECTED";
    student: { firstName: string; lastName: string; account: { username: string } | null };
    purchase: { productId: string; subjectTitle: string; setName: string; order: { orderRef: string } } | null;
    attempt: { attemptRef: string } | null;
  }[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(`/api/webb/admin/requests${search}`);
}

export async function decideAdminRetryRequestApi(requestRef: string, action: "APPROVE" | "REJECT") {
  return webbAdminRequest<{ ok: true; replayed: boolean; effectApplied: boolean }>("/api/webb/admin/requests", {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ requestRef, action, note: action === "APPROVE" ? "อนุมัติเปิดสอบใหม่" : "ปฏิเสธคำร้องเปิดสอบใหม่" }),
  });
}

export type AdminRetryCaseCandidate = {
  id: string;
  name: string;
  username: string;
  email: string;
  purchases: { id: string; attemptRef: string; completionReason: string | null; productId: string; title: string; setName: string; orderRef: string }[];
};

export async function searchAdminRetryCaseCandidatesApi(query: string) {
  const params = new URLSearchParams({ q: query });
  return webbAdminRequest<{ ok: true; data: AdminRetryCaseCandidate[] }>(`/api/webb/admin/approvals/cases?${params}`);
}

export async function createAdminRetryCaseApi(input: {
  studentId: string;
  purchaseId: string;
  attemptRef: string;
  reason: string;
  decision: "approve" | "pending" | "reset";
}) {
  return webbAdminRequest<{ ok: true; data: { requestRef: string; status: string } }>("/api/webb/admin/approvals/cases", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
  });
}

export type AdminAccessApiData = {
  roles: { id: string; key: string; name: string; permissions: Record<string, Record<string, boolean>>; isActive: boolean }[];
  memberships: { id: string; userId: string; roleId: string; isActive: boolean; user: { email: string; fullName: string | null; isActive: boolean; deletedAt: string | null } }[];
};

export type AdminAccessUser = { id: string; email: string; fullName: string | null };

export async function fetchAdminAccessApi(query?: { q?: string; roleId?: string }) {
  const params = new URLSearchParams();
  if (query?.q) params.set("q", query.q);
  if (query?.roleId) params.set("roleId", query.roleId);
  const suffix = params.size ? `?${params}` : "";
  return webbAdminRequest<{ ok: true; data: AdminAccessApiData; availableUsers?: AdminAccessUser[] }>(`/api/webb/admin/access${suffix}`);
}

export async function createAdminMembershipApi(userId: string, roleId: string) {
  return webbAdminRequest<{ ok: true; data: unknown }>("/api/webb/admin/access", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "membership", userId, roleId }),
  });
}

export async function patchAdminAccessApi(input:
  | { kind: "membership"; membershipId: string; isActive: boolean }
  | { kind: "role"; roleId: string; permissions: Record<string, Record<string, boolean>> }) {
  return webbAdminRequest<{ ok: true; data: unknown }>("/api/webb/admin/access", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function decideAdminApprovalApi(ticketId: string, action: "อนุมัติ" | "ปฏิเสธ") {
  try {
    const res = await fetch("/api/webb/admin/approvals", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticketId, action }),
    });
    if (!res.ok) throw new Error("Approval decision failed");
    return await res.json();
  } catch (err) {
    return handleAdminApiFailure(err, "Approval decision");
  }
}

export async function updateAdminAttemptStatusApi(attemptId: string, status: string) {
  try {
    const res = await fetch("/api/webb/admin/attempts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ attemptId, status }),
    });
    if (!res.ok) throw new Error("Update attempt failed");
    return await res.json();
  } catch (err) {
    return handleAdminApiFailure(err, "Update attempt");
  }
}

export type AdminSolutionRecord = {
  id: string;
  examVersionId: string;
  manifestHash: string;
  scopeKey: string;
  partId: string | null;
  content: Record<string, unknown>;
  contentHash: string;
  status: "DRAFT" | "RELEASED" | "RETIRED";
  createdById: string;
  releasedById: string | null;
  releasedAt: string | null;
  retiredAt: string | null;
};

export async function fetchAdminSolutionsApi(examVersionId: string) {
  const query = new URLSearchParams({ examVersionId });
  const result = await webbAdminRequest<{ ok: true; data: AdminSolutionRecord[] }>(
    `/api/webb/admin/solutions?${query}`
  );
  return result.data;
}

export function fetchAdminExamSetSolutionsApi(examSetId: string) {
  const query = new URLSearchParams({ examSetId });
  return webbAdminRequest<{ ok: true; examVersionId: string | null; data: AdminSolutionRecord[] }>(
    `/api/webb/admin/solutions?${query}`,
  );
}

export async function saveAdminSolutionApi(input: {
  examVersionId: string;
  partId?: string | null;
  scopeKey?: string;
  deferPublication?: boolean;
  content: Record<string, unknown>;
}) {
  const result = await webbAdminRequest<{ ok: true; data: AdminSolutionRecord }>(
    "/api/webb/admin/solutions",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }
  );
  return result.data;
}

export async function updateAdminSolutionApi(solutionId: string, content: Record<string, unknown>) {
  const result = await webbAdminRequest<{ ok: true; data: AdminSolutionRecord }>(
    `/api/webb/admin/solutions/${encodeURIComponent(solutionId)}`,
    { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content }) },
  );
  return result.data;
}

export async function uploadAdminSolutionPdfApi(solutionId: string, file: File) {
  const form = new FormData();
  form.set("file", file);
  const result = await webbAdminRequest<{ ok: true; data: { id: string; sha256: string; fileName: string; byteLength: number } }>(
    `/api/webb/admin/solutions/${encodeURIComponent(solutionId)}/pdf`,
    { method: "POST", body: form },
  );
  return result.data;
}

const videoUploads = new WeakMap<File, { solutionId: string; uploadId: string; nextPart: number; updatedAt: number }>();

export type SolutionVideoUploadProgress = { percent: number; remainingSeconds: number | null };

async function retryVideoUpload<T>(send: (attempt: number) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await send(attempt); }
    catch (cause) {
      const retryable = cause instanceof TypeError || (cause instanceof WebbAdminRequestError &&
        (cause.status === 408 || cause.status === 429 || cause.status >= 500));
      if (!retryable || attempt >= 2) throw cause;
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
  }
}

function sendVideoPart(url: string, body: Blob, onBytesSent: (bytes: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = (event) => onBytesSent(event.loaded);
    request.open("PUT", url);
    request.responseType = "json";
    request.setRequestHeader("Content-Type", "application/octet-stream");
    request.onload = () => {
      const result = request.response;
      if (request.status >= 200 && request.status < 300 && result?.ok) {
        resolve();
        return;
      }
      reject(new WebbAdminRequestError(result?.error || "WebB Admin request failed", request.status));
    };
    request.onerror = () => reject(new TypeError("การเชื่อมต่อขาดระหว่างอัปโหลดวิดีโอ กดบันทึกเพื่อลองส่งต่อ"));
    request.onabort = () => reject(new Error("การอัปโหลดวิดีโอถูกยกเลิก"));
    request.send(body);
  });
}

export async function uploadAdminSolutionVideoApi(
  solutionId: string, file: File, onProgress: (progress: SolutionVideoUploadProgress) => void,
) {
  let upload = videoUploads.get(file);
  if (!upload || upload.solutionId !== solutionId || Date.now() - upload.updatedAt >= SOLUTION_VIDEO_UPLOAD_TTL_MS) {
    upload = { solutionId, uploadId: safeRandomUUID(), nextPart: 0, updatedAt: Date.now() };
    videoUploads.set(file, upload);
  }
  const params = new URLSearchParams({ uploadId: upload.uploadId, size: String(file.size), type: file.type });
  const url = `/api/webb/admin/solutions/${encodeURIComponent(solutionId)}/video?${params}`;
  let confirmed = Math.min(file.size, upload.nextPart * SOLUTION_VIDEO_PART_BYTES);
  let sampleStartBytes = confirmed;
  let sampleStartTime = performance.now();
  let lastProgress: SolutionVideoUploadProgress | undefined;
  const reportProgress = (sent: number) => {
    const percent = confirmed === file.size ? 100 : Math.min(99, Math.floor(sent / file.size * 100));
    const elapsed = performance.now() - sampleStartTime;
    const sampleBytes = sent - sampleStartBytes;
    const remainingSeconds = elapsed >= 3_000 && sampleBytes > 0 && sent < file.size
      ? Math.ceil((file.size - sent) * elapsed / sampleBytes / 1_000)
      : null;
    if (lastProgress?.percent === percent && lastProgress.remainingSeconds === remainingSeconds) return;
    lastProgress = { percent, remainingSeconds };
    onProgress(lastProgress);
  };
  reportProgress(confirmed);
  while (confirmed < file.size) {
    const end = Math.min(confirmed + SOLUTION_VIDEO_PART_BYTES, file.size);
    const body = file.slice(confirmed, end);
    const partUrl = `${url}&part=${upload.nextPart}`;
    await retryVideoUpload((attempt) => {
      if (attempt > 0) {
        sampleStartBytes = confirmed;
        sampleStartTime = performance.now();
        reportProgress(confirmed);
      }
      return sendVideoPart(partUrl, body, (bytes) => reportProgress(Math.min(end, confirmed + bytes)));
    });
    confirmed = end;
    upload.nextPart++;
    upload.updatedAt = Date.now();
    reportProgress(confirmed);
  }
  try {
    const result = await retryVideoUpload(() => webbAdminRequest<{ ok: true; data: { id: string; sha256: string; mimeType: string; fileName: string; byteLength: number } }>(url, {
      method: "POST",
      headers: { "X-WebB-Video-Name": encodeURIComponent(Array.from(file.name).slice(0, 180).join("")) },
    }));
    return result.data;
  } catch (cause) {
    if (cause instanceof WebbAdminRequestError && cause.status === 409) videoUploads.delete(file);
    throw cause;
  }
}

export async function updateAdminSolutionActionApi(
  solutionId: string,
  action: "release" | "retire"
) {
  const result = await webbAdminRequest<{ ok: true; data: AdminSolutionRecord; replayed?: boolean }>(
    `/api/webb/admin/solutions/${encodeURIComponent(solutionId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    }
  );
  return result.data;
}

export async function deleteAdminSolutionApi(solutionId: string) {
  return webbAdminRequest<{ ok: true; data: { id: string } }>(
    `/api/webb/admin/solutions/${encodeURIComponent(solutionId)}`,
    { method: "DELETE" },
  );
}
