const MAX_CACHE_ENTRIES = 12;
const MAX_CACHE_ENTRY_BYTES = 25 * 1024 * 1024;
const MAX_CACHE_BYTES = 64 * 1024 * 1024;
const cachedSizes = new WeakMap<Map<string, Promise<ArrayBuffer>>, Map<string, number>>();

export function loadTrialPdfBytes(src: string, cache: Map<string, Promise<ArrayBuffer>>): Promise<ArrayBuffer> {
  const cached = cache.get(src);
  if (cached) {
    cache.delete(src);
    cache.set(src, cached);
    return cached;
  }
  const sizes = cachedSizes.get(cache) ?? new Map<string, number>();
  cachedSizes.set(cache, sizes);
  for (const key of sizes.keys()) if (!cache.has(key)) sizes.delete(key);
  const evict = (key: string) => { cache.delete(key); sizes.delete(key); };
  const pending = fetch(src, { credentials: "same-origin" }).then((response) => {
    if (!response.ok) throw new Error(`Failed to fetch PDF from ${src}: HTTP ${response.status}`);
    return response.arrayBuffer();
  });
  const oldest = cache.keys().next().value;
  if (cache.size >= MAX_CACHE_ENTRIES && oldest !== undefined) evict(oldest);
  cache.set(src, pending);
  void pending.then((bytes) => {
    if (cache.get(src) !== pending) return;
    if (bytes.byteLength > MAX_CACHE_ENTRY_BYTES) { evict(src); return; }
    sizes.set(src, bytes.byteLength);
    let total = [...cache.keys()].reduce((sum, key) => sum + (sizes.get(key) ?? 0), 0);
    for (const key of cache.keys()) {
      if (total <= MAX_CACHE_BYTES) break;
      const size = sizes.get(key);
      if (size === undefined) continue;
      total -= size;
      evict(key);
    }
  }, () => {
    if (cache.get(src) === pending) evict(src);
  });
  return pending;
}
