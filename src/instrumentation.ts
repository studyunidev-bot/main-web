export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    if (process.env.NEXT_PHASE === "phase-production-build") return;
    const { startRegistrationEmailWorker } = await import("./server/webb/registration-email");
    startRegistrationEmailWorker();
  }
}
