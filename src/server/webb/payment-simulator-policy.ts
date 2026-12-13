type SimulatorEnvironment = Readonly<Record<string, string | undefined>>;

export type WebbPaymentOutcome = "success" | "failed" | "cancelled" | "timeout";

export const WEBB_DEMO_PAYMENT_METHOD = "Payment Simulator (Demo)";
const PAYMENT_WINDOW_MS = 60 * 60 * 1_000;

export function readWebbPublicDemoExamSetId(environment: SimulatorEnvironment) {
  const value = environment.WEBB_PUBLIC_DEMO_EXAM_SET_ID?.trim();
  return value && /^[a-zA-Z0-9_-]{1,128}$/.test(value) ? value : null;
}

export function isWebbPublicDemoOrder(order: {
  paymentMethod: string;
  items: readonly { examSetId: string | null }[];
  bundle?: unknown;
}, demoExamSetId: string | null) {
  return demoExamSetId !== null && order.paymentMethod === WEBB_DEMO_PAYMENT_METHOD &&
    !order.bundle && order.items.length === 1 && order.items[0].examSetId === demoExamSetId;
}

export function webbPaymentDeadline(createdAt: Date) {
  return new Date(createdAt.getTime() + PAYMENT_WINDOW_MS);
}

export function webbPaymentOutcome(createdAt: Date, now: Date, requested: WebbPaymentOutcome): WebbPaymentOutcome {
  return now >= webbPaymentDeadline(createdAt) ? "timeout" : requested;
}

export function withWebbPaymentWindow<T extends { createdAt: Date }>(order: T, simulatorEnabled: boolean) {
  return { ...order, simulatorEnabled, expiresAt: simulatorEnabled ? webbPaymentDeadline(order.createdAt) : null };
}

export function isWebbPaymentSimulatorEnabled(environment: SimulatorEnvironment, studentId: string): boolean {
  const isTestEnvironment = ["development", "test"].includes(environment.NODE_ENV || "") ||
    (environment.NODE_ENV === "production" && environment.WEBB_UAT_MODE === "true");
  if (!studentId || !isTestEnvironment || environment.WEBB_PAYMENT_SIMULATOR_ENABLED !== "true") return false;
  const allowedHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
  const urlValue = environment.DATABASE_URL;
  if (!urlValue) return false;
  try {
    const databaseUrl = new URL(urlValue);
    const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1));
    const isLocalE2eDatabase = allowedHosts.has(databaseUrl.hostname) &&
      (!databaseUrl.port || databaseUrl.port === "5432") &&
      /(^|[_-])(e2e|test|closeout)([_-]|$)/i.test(databaseName);
    if (!isLocalE2eDatabase) return false;
  } catch {
    return false;
  }
  const allowedIds = (environment.WEBB_PAYMENT_SIMULATOR_STUDENT_IDS || "").split(",").map((id) => id.trim()).filter(Boolean);
  return allowedIds.length > 0 && (allowedIds.includes("*") || allowedIds.includes(studentId));
}
