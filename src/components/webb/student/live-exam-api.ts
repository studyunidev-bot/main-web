type JsonResponse = { ok: boolean; status: number; json(): Promise<unknown> };
type Fetcher = (url: string, init: RequestInit) => Promise<JsonResponse>;

export class LiveExamApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  constructor(message: string, status: number, code: string | null = null) {
    super(message);
    this.status = status;
    this.code = code;
    this.name = "LiveExamApiError";
  }
}

function createRequest(fetcher: Fetcher) {
  return async function request<T>(url: string, init: RequestInit = {}): Promise<T> {
    const response = await fetcher(url, { ...init, credentials: "same-origin", cache: "no-store" });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload || typeof payload !== "object" || !("ok" in payload) || !payload.ok) {
      const error = payload && typeof payload === "object" && "error" in payload && typeof payload.error === "string"
        ? payload.error : `WebB request failed (${response.status})`;
      const code = payload && typeof payload === "object" && "code" in payload && typeof payload.code === "string"
        ? payload.code : null;
      throw new LiveExamApiError(error, response.status, code);
    }
    if (!("data" in payload)) throw new Error("WebB API response is missing data");
    return payload.data as T;
  };
}

export function createLiveExamApi(fetcher: Fetcher = fetch) {
  const request = createRequest(fetcher);
  function saveAnswers(path: string, payload: { expectedUpdatedAt: string; answers: Record<string, unknown> }) {
    const body = JSON.stringify(payload);
    return request<unknown>(path, {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body,
      keepalive: new TextEncoder().encode(body).byteLength < 32_000,
    });
  }
  const pendingTrialStarts = new Map<string, Promise<unknown>>();
  let trialSession: Promise<unknown> | undefined;
  function ensureTrialSession() {
    trialSession ??= request("/api/webb/exam/trial", { method: "POST" }).catch((error) => {
      trialSession = undefined;
      throw error;
    });
    return trialSession;
  }
  const startTrial = (product: string, set: string, restartFrom?: string, entryId?: string) => {
    const key = `${product}\0${set}\0${restartFrom ?? ""}\0${entryId ?? ""}`;
    const pending = pendingTrialStarts.get(key);
    if (pending) return pending;

    const start = () => request<unknown>("/api/webb/exam/trial/attempts", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ product, set, restartFrom, entryId }),
    });
    const next = entryId ? (async () => {
      await ensureTrialSession();
      try {
        return await start();
      } catch (error) {
        if (!(error instanceof LiveExamApiError) || error.code !== "TRIAL_SESSION_REQUIRED") throw error;
        trialSession = undefined;
        await ensureTrialSession();
        return start();
      }
    })() : start();
    pendingTrialStarts.set(key, next);
    void next.finally(() => {
      if (pendingTrialStarts.get(key) === next) pendingTrialStarts.delete(key);
    }).catch(() => {});
    return next;
  };
  return {
    start(purchaseId: string) {
      return request<unknown>("/api/webb/exam/attempts", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ purchaseId }),
      });
    },
    load(attemptOrPurchaseId: string) {
      return request<unknown>(`/api/webb/exam/attempts/${encodeURIComponent(attemptOrPurchaseId)}`);
    },
    save(attemptId: string, payload: { expectedUpdatedAt: string; answers: Record<string, unknown> }) {
      return saveAnswers(`/api/webb/exam/attempts/${encodeURIComponent(attemptId)}`, payload);
    },
    submit(attemptId: string, answers: Record<string, unknown>) {
      return request<unknown>(`/api/webb/exam/attempts/${encodeURIComponent(attemptId)}/submit`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers }),
      });
    },
    heartbeat(attemptId: string) {
      return request<unknown>(`/api/webb/exam/attempts/${encodeURIComponent(attemptId)}/heartbeat`, { method: "POST" });
    },
    startTrial,
    loadTrial(attemptId: string) {
      return request<unknown>(`/api/webb/exam/trial/attempts/${encodeURIComponent(attemptId)}`);
    },
    loadCurrentTrial(product: string, set: string) {
      return request<unknown>(`/api/webb/exam/trial?product=${encodeURIComponent(product)}&set=${encodeURIComponent(set)}`);
    },
    saveTrial(attemptId: string, payload: { expectedUpdatedAt: string; answers: Record<string, unknown> }) {
      return saveAnswers(`/api/webb/exam/trial/attempts/${encodeURIComponent(attemptId)}`, payload);
    },
    submitTrial(attemptId: string, answers: Record<string, unknown>) {
      return request<{ id?: string }>(`/api/webb/exam/trial/attempts/${encodeURIComponent(attemptId)}/submit`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers }),
      });
    },
  };
}

export const liveExamApi = createLiveExamApi();
