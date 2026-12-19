import type { Direction, Like, Occasion, Purpose, Register } from "./types";
import layers from "./layers.json";

/**
 * A brief is read in three layers, each with one job:
 *  - register (luxury, mass, youth, wellness) sets the energy ceiling and the sound palette
 *  - occasion (festive, romance, sport) adds cultural colour
 *  - purpose (launch, offer, story, tutorial) sets the shape: where the lift goes
 * When layers pull apart, register decides how much, occasion which colour, purpose where.
 */
type Layer = { words: string[]; sound: string };
export const REGISTERS = layers.registers as Record<Register, Layer & { tempo: [number, number]; energy: string; lead: string; tags: string[]; speed: string[] }>;
export const OCCASIONS = layers.occasions as Record<Occasion, Layer & { accent: string; key: string; tags: string[] }>;
export const PURPOSES = layers.purposes as Record<Purpose, Layer & { shape: string; tags: string[] }>;

function pick<K extends string>(map: Record<K, { words: string[] }>, text: string, fallback: K): [K, string[]] {
  let best = fallback;
  let found: string[] = [];
  for (const k of Object.keys(map) as K[]) {
    const hits = map[k].words.filter((w) => text.includes(w));
    if (hits.length > found.length) {
      best = k;
      found = hits;
    }
  }
  return [best, found];
}

/** Rule-based reading of a brief. Works with no AI at all. */
export function readBrief(brief: string): Direction {
  const t = ` ${brief.toLowerCase()} `;
  const [register, rw] = pick(REGISTERS, t, "Mass");
  const [occasion, ow] = pick(OCCASIONS, t, "Everyday");
  const [purpose, pw] = pick(PURPOSES, t, "Launch");
  return compose(register, occasion, purpose, { register: rw, occasion: ow, purpose: pw }, "rules");
}

/** Build the full recipe from the three layers (also used after the user taps a different chip). */
export function compose(register: Register, occasion: Occasion, purpose: Purpose, why: Direction["why"], source: Direction["source"], extraTags: string[] = []): Direction {
  const R = REGISTERS[register];
  const O = OCCASIONS[occasion];
  const P = PURPOSES[purpose];
  // Festive lifts the floor a little, but luxury still caps the energy.
  const lo = R.tempo[0] + (occasion === "Festive" ? 8 : 0) + (purpose === "Offer" ? 6 : 0);
  const hi = Math.min(R.tempo[1] + (occasion === "Festive" || occasion === "Sport" ? 6 : 0) + (purpose === "Offer" ? 8 : 0), register === "Luxury" ? 108 : 140);
  const tags = [...new Set([...extraTags, ...O.tags.slice(0, 2), ...R.tags.slice(0, 3), ...P.tags.slice(0, 1)])];
  return {
    register,
    occasion,
    purpose,
    why,
    tempo: [lo, hi],
    energy: R.energy + (occasion === "Festive" ? ", celebratory" : ""),
    lead: R.lead,
    accent: O.accent,
    key: O.key,
    shape: P.shape,
    tags,
    speed: purpose === "Offer" && register !== "Luxury" ? ["high", "veryhigh"] : R.speed,
    instrumental: purpose !== "Story",
    source,
  };
}

/** A chart song as a sound reference: keep the direction, move tempo and genre toward the song. */
export function applyLike(d: Direction, like: Like): Direction {
  const g = like.genre;
  const genreTags: string[] =
    g === "Hip-Hop/Rap" ? ["hiphop", "beat"] :
    g === "Bollywood" ? ["indian", "pop", "romantic"] :
    g === "Tamil" || g === "Telugu" || g === "Regional Indian" ? ["indian", "folk", "percussion"] :
    g === "Indian Pop" || g === "Punjabi" ? ["indian", "pop", "dance"] :
    g === "Holiday" ? ["christmas", "festive"] :
    g === "Country" ? ["country", "acoustic"] :
    g === "Latin" || g === "Urbano latino" ? ["latin", "reggaeton"] :
    g === "Dance" ? ["dance", "electronic"] : ["pop"];
  let speed = d.speed;
  let tempo = d.tempo;
  if (like.bpm) {
    const b = like.bpm;
    speed = b < 80 ? ["verylow", "low"] : b < 100 ? ["low", "medium"] : b < 122 ? ["medium", "high"] : ["high", "veryhigh"];
    tempo = [Math.max(55, b - 6), b + 6];
  }
  return { ...d, tags: [...new Set([...genreTags, ...d.tags])].slice(0, 7), speed, tempo };
}
