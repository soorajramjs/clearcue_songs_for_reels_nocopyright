import type { Direction, Track } from "./types";

const API = "https://api.jamendo.com/v3.0/tracks/";

interface JTrack {
  id: string;
  name: string;
  duration: number;
  artist_name: string;
  audio: string;
  audiodownload: string;
  audiodownload_allowed?: boolean;
  shareurl: string;
  image: string;
  license_ccurl: string;
  musicinfo?: { vocalinstrumental?: string; speed?: string; tags?: { genres?: string[]; instruments?: string[]; vartags?: string[] } };
}

/** Only licences that allow commercial use and editing: CC BY (credit needed) and CC0 (no credit). */
function licenceOf(url: string): { ok: boolean; label: string; credit: boolean } {
  const u = url.toLowerCase();
  if (u.includes("publicdomain") || u.includes("/zero/")) return { ok: true, label: "CC0", credit: false };
  const m = u.match(/licenses\/([a-z-]+)\/([\d.]+)/);
  if (!m) return { ok: false, label: "?", credit: true };
  const kind = m[1];
  if (kind !== "by") return { ok: false, label: kind.toUpperCase(), credit: true }; // drops NC, ND and SA
  return { ok: true, label: `CC BY ${m[2]}`, credit: true };
}

async function query(params: Record<string, string>): Promise<JTrack[]> {
  const id = process.env.JAMENDO_CLIENT_ID;
  if (!id) throw new Error("NO_KEY");
  const q = new URLSearchParams({
    client_id: id,
    format: "json",
    limit: "40",
    include: "musicinfo licenses",
    audioformat: "mp32",
    audiodlformat: "mp32",
    ccnc: "false",
    ccnd: "false",
    ccsa: "false",
    durationbetween: "40_420",
    ...params,
  });
  const res = await fetch(`${API}?${q}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) return [];
  const j = await res.json();
  if (j.headers?.status !== "success") return [];
  return j.results as JTrack[];
}

/** Search the catalogue for the direction, then rank what comes back. */
export async function searchTracks(d: Direction, lengthSec: number): Promise<Track[]> {
  const base: Record<string, string> = {};
  if (d.instrumental) base.vocalinstrumental = "instrumental";

  // Strict first, then looser, so niche briefs still return something.
  const seen = new Map<string, JTrack>();
  const attempts: Record<string, string>[] = [
    { ...base, fuzzytags: d.tags.slice(0, 4).join(" "), speed: d.speed.join(" "), boost: "popularity_total" },
    { ...base, fuzzytags: d.tags.slice(0, 2).join(" "), boost: "popularity_total" },
    { fuzzytags: d.tags.slice(0, 1).join(" "), order: "popularity_total" },
  ];
  for (const a of attempts) {
    for (const t of await query(a)) seen.set(t.id, t);
    if (seen.size >= 24) break;
  }

  const want = new Set(d.tags);
  const tracks: Track[] = [];
  for (const t of seen.values()) {
    const lic = licenceOf(t.license_ccurl || "");
    if (!lic.ok) continue;
    if (t.audiodownload_allowed === false) continue;
    if (t.duration < lengthSec) continue;
    const mi = t.musicinfo ?? {};
    const tags = [...(mi.tags?.genres ?? []), ...(mi.tags?.instruments ?? []), ...(mi.tags?.vartags ?? [])].map((x) => x.toLowerCase());
    const hits = tags.filter((x) => want.has(x));
    let score = hits.length * 12;
    if (mi.speed && d.speed.includes(mi.speed)) score += 15;
    if (d.instrumental && mi.vocalinstrumental === "instrumental") score += 6;
    if (!d.instrumental && mi.vocalinstrumental === "vocal") score += 4;
    tracks.push({
      id: t.id,
      name: t.name,
      artist: t.artist_name,
      duration: t.duration,
      audio: t.audio,
      download: t.audiodownload || null,
      page: t.shareurl,
      image: t.image,
      licenceUrl: t.license_ccurl,
      licence: lic.label,
      credit: lic.credit,
      tags: [...new Set(tags)].slice(0, 6),
      speed: mi.speed ?? null,
      vocal: mi.vocalinstrumental ?? null,
      score,
      why: hits.length ? `matches ${hits.slice(0, 3).join(", ")}` : "closest in feel",
    });
  }
  tracks.sort((a, b) => b.score - a.score);
  // Keep artists varied in the top three.
  const out: Track[] = [];
  const artists = new Set<string>();
  for (const t of tracks) {
    if (out.length < 3 && artists.has(t.artist)) continue;
    out.push(t);
    artists.add(t.artist);
    if (out.length >= 9) break;
  }
  return out;
}
