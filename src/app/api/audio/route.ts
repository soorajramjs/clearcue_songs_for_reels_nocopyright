/**
 * Streams audio from the two places ClearCue uses, so the browser can read the samples
 * (for the waveform, the cut and the tempo of a chart preview). Nothing else is proxied.
 */
const ALLOWED = [/(^|\.)jamendo\.com$/, /^audio-ssl\.itunes\.apple\.com$/, /(^|\.)mzstatic\.com$/];

export async function GET(req: Request) {
  const target = new URL(req.url).searchParams.get("u");
  let url: URL;
  try {
    url = new URL(target ?? "");
  } catch {
    return new Response("Bad url", { status: 400 });
  }
  if (url.protocol !== "https:" || !ALLOWED.some((r) => r.test(url.hostname))) {
    return new Response("Not allowed", { status: 403 });
  }
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok || !res.body) return new Response("Upstream error", { status: 502 });
  return new Response(res.body, {
    headers: {
      "content-type": res.headers.get("content-type") ?? "audio/mpeg",
      "cache-control": "public, max-age=86400",
    },
  });
}
