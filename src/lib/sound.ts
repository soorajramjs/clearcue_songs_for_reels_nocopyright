/* eslint-disable @typescript-eslint/no-unused-vars -- destructuring drops the fingerprint before sending */
import catalogueFile from "@/data/catalogue.json";
import chartsFile from "@/data/charts.json";
import directionsFile from "@/data/directions.json";
import type { ChartSong, Direction, Heard, Market, Track } from "./types";
import { describe, shared } from "./heard";

/*
 * Matching by sound. Every catalogue track and chart song was listened to offline
 * (pipeline/) and has a CLAP fingerprint: a 512-number summary of how it sounds.
 * Briefs get one too (each music direction was described in words and turned into
 * the same kind of fingerprint). Matching is then just "which tracks are closest".
 */

type Stored = Omit<Track, "score" | "why" | "shares"> & { heard: Heard; emb: string };
type StoredChart = Omit<ChartSong, "lang"> & { heard?: Heard; emb?: string };

function unpack(b64: string): Float32Array {
  const bytes = Buffer.from(b64, "base64");
  const v = new Float32Array(bytes.length);
  let n = 0;
  for (let i = 0; i < bytes.length; i++) {
    v[i] = (bytes[i] << 24) >> 24; // int8
    n += v[i] * v[i];
  }
  n = Math.sqrt(n) || 1;
  for (let i = 0; i < v.length; i++) v[i] /= n;
  return v;
}
const dot = (a: Float32Array, b: Float32Array) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/* ---------- words from CLAP scores, relative to everything we've listened to ---------- */

const labelNames = ((chartsFile as unknown as { labels?: Record<string, string[]> }).labels ?? {}) as Record<string, string[]>;
const allScores: Record<string, number[]>[] = [
  ...Object.values((chartsFile as unknown as { markets?: Record<string, StoredChart[]> }).markets ?? {}).flat().map((s) => s.heard?.sc),
  ...(catalogueFile as unknown as { tracks: Stored[] }).tracks.map((t) => t.heard?.sc),
].filter(Boolean) as Record<string, number[]>[];
const stats: Record<string, { mean: number[]; sd: number[] }> = {};
for (const g of Object.keys(labelNames)) {
  const rows = allScores.map((r) => r[g]).filter(Boolean);
  const n = labelNames[g].length;
  const mean = Array.from({ length: n }, (_, i) => rows.reduce((a, r) => a + r[i], 0) / (rows.length || 1));
  const sd = Array.from({ length: n }, (_, i) => Math.sqrt(rows.reduce((a, r) => a + (r[i] - mean[i]) ** 2, 0) / (rows.length || 1)) || 1);
  stats[g] = { mean, sd };
}
/** CLAP leans toward a few labels for everything; keep a label only if this song stands out on it. */
const RULES: Record<string, { min: number; max: number; only?: string[] }> = {
  voice: { min: 1.4, max: 1, only: ["rap", "female vocals", "choir"] },
  lead: { min: 1.2, max: 2 },
  mood: { min: 1.0, max: 1 },
};
function words(h: Heard): Heard {
  const out: Heard = { ...h, voice: [], lead: [], mood: [] };
  if (!h.sc) return out;
  for (const [g, r] of Object.entries(RULES)) {
    const sc = h.sc[g];
    const st = stats[g];
    if (!sc || !st) continue;
    const ranked = labelNames[g]
      .map((name, i) => ({ name, z: (sc[i] - st.mean[i]) / st.sd[i] }))
      .filter((x) => x.z >= r.min && (!r.only || r.only.includes(x.name)))
      .sort((a, b) => b.z - a.z)
      .slice(0, r.max)
      .map((x) => x.name);
    (out as unknown as Record<string, string[]>)[g] = ranked;
  }
  delete out.sc;
  return out;
}

const catalogue = (catalogueFile as unknown as { tracks: Stored[] }).tracks.map((t) => ({ t: { ...t, heard: words(t.heard) }, v: unpack(t.emb) }));
const directions = new Map(Object.entries(directionsFile as unknown as Record<string, string>).map(([k, b]) => [k, unpack(b)]));
const charts = (chartsFile as unknown as { updated?: string; markets: Record<string, StoredChart[]> });
const chartVecs = new Map<string, Float32Array>();
for (const [m, songs] of Object.entries(charts.markets ?? {})) for (const s of songs) if (s.emb) chartVecs.set(`${m}:${s.id}`, unpack(s.emb));

export const hasIndex = () => catalogue.length > 0;
export const chartsUpdated = () => charts.updated ?? null;

/** Analysed chart songs (without fingerprints, which stay on the server). */
export function analysedCharts(market: Market): ChartSong[] | null {
  const songs = charts.markets?.[market];
  if (!songs?.length) return null;
  return songs.map(({ emb: _e, heard, ...s }) => ({ ...s, heard: heard ? words(heard) : undefined, lang: null }));
}

export function chartSong(market: Market, id: string): (ChartSong & { heard?: Heard }) | null {
  const s = charts.markets?.[market]?.find((x) => x.id === id);
  if (!s) return null;
  const { emb: _e, heard, ...rest } = s;
  return { ...rest, heard: heard ? words(heard) : undefined, lang: null };
}

/* ---------- matching ---------- */

function z(xs: number[]): number[] {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) || 1;
  return xs.map((x) => (x - m) / sd);
}

export function matchBySound(d: Direction, length: number, like?: { market: Market; id: string } | null): { tracks: Track[]; likeHeard: Heard | null } {
  const pool = catalogue.filter(({ t }) => t.duration >= length);
  if (!pool.length) return { tracks: [], likeHeard: null };
  const dv = directions.get(`${d.register}|${d.occasion}|${d.purpose}`);
  const lv = like ? chartVecs.get(`${like.market}:${like.id}`) : undefined;
  const likeHeard = like ? (chartSong(like.market, like.id)?.heard ?? null) : null;

  const fitBrief = z(pool.map(({ v }) => (dv ? dot(dv, v) : 0)));
  const fitLike = lv ? z(pool.map(({ v }) => dot(lv, v))) : null;
  const targetBpm = likeHeard?.bpm ?? (d.tempo[0] + d.tempo[1]) / 2;
  const tags = new Set(d.tags);

  const scored = pool.map(({ t }, i) => {
    const h = t.heard;
    const near = Math.min(Math.abs(h.bpm - targetBpm), Math.abs(h.bpm * 2 - targetBpm), Math.abs(h.bpm - targetBpm * 2));
    let s = fitLike ? 0.62 * fitLike[i] + 0.38 * fitBrief[i] : fitBrief[i];
    s += 0.5 * Math.max(0, 1 - near / 18); // tempo in range
    if (!lv) s += 0.12 * t.tags.filter((x) => tags.has(x)).length;
    if (!lv && d.instrumental && h.voice[0] === "instrumental") s += 0.25;
    if (likeHeard && likeHeard.keyConf >= 0.5 && h.mode === likeHeard.mode) s += 0.2;
    return { t, s };
  });
  scored.sort((a, b) => b.s - a.s);

  const out: Track[] = [];
  const artists = new Set<string>();
  for (const { t, s } of scored) {
    if (out.length < 3 && artists.has(t.artist)) continue;
    artists.add(t.artist);
    const { emb: _e, ...rest } = t;
    const shares = likeHeard ? shared(t.heard, likeHeard) : undefined;
    out.push({
      ...rest,
      score: Math.round(s * 100) / 100,
      why: describe(t.heard).slice(0, 4).join(" · "),
      shares,
    });
    if (out.length >= 9) break;
  }
  return { tracks: out, likeHeard };
}
