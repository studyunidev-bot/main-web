type PaymentEvent = { id: string; order: string; type: string; status: string; received: string };
type ProjectionStorage = { read: (key: string, fallback: unknown) => unknown; write: (key: string, value: unknown) => void };
/** Payment events are Admin presentation projections; the Client order remains authoritative. */
export function projectPaymentEvent(event: PaymentEvent, storage: ProjectionStorage): void {
  const currentKey = "webb-admin-mock:webhooks";
  const legacyKey = "webb-admin-demo:webhooks";
  const existing = storage.read(currentKey, storage.read(legacyKey, []));
  const rows = Array.isArray(existing) ? existing.filter((item): item is PaymentEvent =>
    !!item && typeof item === "object" && ["id", "order", "type", "status", "received"].every((key) => typeof item[key] === "string")) : [];
  const next = [event, ...rows];
  storage.write(currentKey, next);
  storage.write(legacyKey, next);
}
