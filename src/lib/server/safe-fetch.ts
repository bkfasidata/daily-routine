import { isPublicHttpUrl } from "@/features/english/lib/media";

/** Fetch a public URL with a timeout, a size cap and a check on every redirect hop. */
export async function safeFetchText(url: string, { maxBytes = 5_000_000, timeoutMs = 10_000, accept = "*/*" } = {}): Promise<string> {
  let current = url;
  for (let hop = 0; hop < 5; hop++) {
    if (!isPublicHttpUrl(current)) throw new Error("blocked_url");
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(timeoutMs), headers: { Accept: accept, "User-Agent": "LifeUp/1.0 (+podcast reader)" } });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error("bad_redirect");
      current = new URL(loc, current).toString();
      continue;
    }
    if (!res.ok) throw new Error(`http_${res.status}`);
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > maxBytes) throw new Error("too_large");
    const reader = res.body?.getReader();
    if (!reader) return "";
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new Error("too_large");
      }
      chunks.push(value);
    }
    return new TextDecoder().decode(Buffer.concat(chunks));
  }
  throw new Error("too_many_redirects");
}
