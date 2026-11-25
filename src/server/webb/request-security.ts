export function hasWebbSameOrigin(request: Request): boolean {
  try {
    const origin = request.headers.get("origin");
    const requestHost = request.headers.get("x-forwarded-host") || request.headers.get("host");
    const requestProto = request.headers.get("x-forwarded-proto") || new URL(request.url).protocol.replace(":", "");
    if (!origin || !requestHost) return false;
    const originUrl = new URL(origin);
    const originProto = originUrl.protocol.replace(":", "");
    return originProto.toLowerCase() === requestProto.toLowerCase() && originUrl.host.toLowerCase() === requestHost.toLowerCase();
  } catch {
    return false;
  }
}
