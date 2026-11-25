/** Canonical identifiers are independent of the human-readable legacy reference. */
export function attachOrderIdentity<T extends { id?: string }>(order: T, createId: () => string): T & { id: string } {
  return { ...order, id: order.id || `webb-order:${createId()}` };
}
export function purchaseIdentity(orderId: string, index: number): string {
  return `${orderId}:item:${index}`;
}

export function newMockId(): string {
  return globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
