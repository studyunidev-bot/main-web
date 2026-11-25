const baseUrl = process.env.WEBB_APP_URL || "http://127.0.0.1:3000";
const token = process.env.WEBB_EXAM_SWEEP_TOKEN;
if (!token) throw new Error("WEBB_EXAM_SWEEP_TOKEN is required");

let running = false;
async function sweep() {
  if (running) return;
  running = true;
  try {
    const response = await fetch(new URL("/api/webb/internal/exam-sweep", baseUrl), {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(55_000),
    });
    if (!response.ok) throw new Error(`Exam sweep returned HTTP ${response.status}`);
  } catch (error) {
    console.error("[WebB Exam Sweep Worker]", error);
  } finally {
    running = false;
  }
}

await sweep();
setInterval(() => void sweep(), 60_000);
