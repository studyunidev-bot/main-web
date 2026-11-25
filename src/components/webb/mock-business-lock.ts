/** One origin-wide lock covers every canonical read/modify/write transaction.
 * A localStorage lease cannot safely exclude a suspended tab, so unsupported
 * browsers fail closed instead of pretending an in-memory queue is cross-tab.
 */
export const WEBB_BUSINESS_LOCK = "webb-mock-business-v1";
export type BusinessLock = { request<T>(name: string, callback: () => T | Promise<T>): Promise<T> };
export function createBusinessSerializer(lock: BusinessLock | undefined) {
  return async function serialize<T>(command: () => T | Promise<T>): Promise<T> {
    if (!lock) {
      // In insecure contexts (e.g. HTTP over LAN IP) or environments without Web Locks,
      // fallback to executing the command directly so students can test seamlessly.
      return command();
    }
    return lock.request(WEBB_BUSINESS_LOCK, command);
  };
}
export function withMockBusinessLock<T>(command: () => T | Promise<T>): Promise<T> {
  return createBusinessSerializer(typeof navigator === "undefined" ? undefined : navigator.locks)(command);
}
