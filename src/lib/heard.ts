import type { Heard } from "./types";

/*
 * Plain words for what the analysis heard. Tempo, key, bass and drums are measured;
 * vocals, lead sound and mood are what CLAP recognised, kept only where the song
 * stands out from typical music (see words() in sound.ts).
 * Style is left to the source's own genre label (Apple, Jamendo), which is more reliable.
 */
export function describe(h: Heard): string[] {
  const out: string[] = [`~${h.bpm} BPM`];
  if (h.keyConf >= 0.7) out.push(h.mode === "minor" ? "minor key, moody" : "major key, bright");
  if (h.voice[0]) out.push(h.voice[0]);
  if (h.bass >= 0.55) out.push("heavy bass");
  out.push(h.perc >= 0.36 ? "drum-led" : h.perc <= 0.15 ? "light on drums" : "steady beat");
  if (h.lead[0]) out.push(h.lead.slice(0, 2).join(" + "));
  if (h.mood[0]) out.push(`${h.mood[0]} mood`);
  return out;
}

/** What a catalogue track has in common with the chart song picked as a reference. */
export function shared(a: Heard, b: Heard): string[] {
  const s: string[] = [];
  const near = Math.min(Math.abs(a.bpm - b.bpm), Math.abs(a.bpm * 2 - b.bpm), Math.abs(a.bpm - b.bpm * 2));
  if (near <= 6) s.push(`same tempo`);
  else if (near <= 12) s.push("close tempo");
  if (a.keyConf >= 0.7 && b.keyConf >= 0.7 && a.mode === b.mode) s.push(`${a.mode} key`);
  if (a.bass >= 0.55 && b.bass >= 0.55) s.push("heavy bass");
  if (a.perc >= 0.36 && b.perc >= 0.36) s.push("drum-led");
  const both = (x: string[], y: string[]) => x.filter((v) => y.includes(v));
  for (const v of both(a.lead, b.lead)) s.push(v);
  for (const v of both(a.mood, b.mood)) s.push(`${v} mood`);
  for (const v of both(a.voice, b.voice)) s.push(v);
  return [...new Set(s)].slice(0, 4);
}
