/* Browser-only audio helpers: decode, find the best cut, draw, estimate tempo, export. */

const proxied = (u: string) => `/api/audio?u=${encodeURIComponent(u)}`;

let ctx: AudioContext | null = null;
function audioCtx() {
  ctx ??= new AudioContext();
  return ctx;
}

const cache = new Map<string, Promise<AudioBuffer>>();
export function loadBuffer(url: string): Promise<AudioBuffer> {
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(proxied(url))
        .then((r) => {
          if (!r.ok) throw new Error("audio fetch failed");
          return r.arrayBuffer();
        })
        .then((b) => audioCtx().decodeAudioData(b)),
    );
  }
  return cache.get(url)!;
}

/** Loudness every 0.1 s (mono RMS). */
function envelope(buf: AudioBuffer, hop = 0.1): number[] {
  const step = Math.floor(buf.sampleRate * hop);
  const chans = Array.from({ length: buf.numberOfChannels }, (_, i) => buf.getChannelData(i));
  const out: number[] = [];
  for (let s = 0; s + step <= buf.length; s += step) {
    let sum = 0;
    for (let i = s; i < s + step; i += 4) {
      let v = 0;
      for (const c of chans) v += c[i];
      v /= chans.length;
      sum += v * v;
    }
    out.push(Math.sqrt(sum / (step / 4)));
  }
  return out;
}

/**
 * Pick where to start the cut so the track's biggest lift lands on the key moment,
 * the opening isn't silent, and the window doesn't run past the end.
 */
export function bestCut(buf: AudioBuffer, length: number, key: number): number {
  const env = envelope(buf);
  const hop = 0.1;
  const dur = buf.duration;
  if (dur <= length + 0.5) return 0;
  const mean = (a: number, b: number) => {
    const i0 = Math.max(0, Math.round(a / hop));
    const i1 = Math.min(env.length, Math.round(b / hop));
    if (i1 <= i0) return 0;
    let s = 0;
    for (let i = i0; i < i1; i++) s += env[i];
    return s / (i1 - i0);
  };
  const overall = mean(0, dur) || 1e-6;
  let best = 0;
  let bestScore = -Infinity;
  for (let s = 0; s <= dur - length - 0.2; s += 0.25) {
    const k = s + key;
    const lift = mean(k, k + 2) - mean(k - 3, k);
    const opening = mean(s, s + 1.5) / overall; // avoid silent starts
    const body = mean(s, s + length) / overall; // avoid quiet stretches
    const score = lift / overall * 3 + Math.min(opening, 1) * 0.8 + Math.min(body, 1.2) * 0.6 - (s < 1 ? 0.1 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  return best;
}

/** n bar heights (0..1) for a slice of the track. */
export function peaks(buf: AudioBuffer, start: number, length: number, n = 110): number[] {
  const data = buf.getChannelData(0);
  const s0 = Math.floor(start * buf.sampleRate);
  const per = Math.floor((length * buf.sampleRate) / n);
  const out: number[] = [];
  let max = 1e-6;
  for (let b = 0; b < n; b++) {
    let m = 0;
    const from = s0 + b * per;
    for (let i = from; i < from + per && i < data.length; i += 8) m = Math.max(m, Math.abs(data[i]));
    out.push(m);
    max = Math.max(max, m);
  }
  return out.map((v) => v / max);
}

/** Rough tempo from onset strength autocorrelation. Good enough to say "about 96 BPM". */
export function estimateBpm(buf: AudioBuffer): number | null {
  const hop = 0.01;
  const env = envelope(buf, hop);
  const onset = env.map((v, i) => Math.max(0, v - (env[i - 1] ?? v)));
  const lagMin = Math.round(60 / 170 / hop);
  const lagMax = Math.round(60 / 65 / hop);
  let bestLag = 0;
  let best = 0;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let s = 0;
    for (let i = lag; i < onset.length; i++) s += onset[i] * onset[i - lag];
    if (s > best) {
      best = s;
      bestLag = lag;
    }
  }
  if (!bestLag) return null;
  let bpm = 60 / (bestLag * hop);
  while (bpm < 70) bpm *= 2;
  while (bpm > 160) bpm /= 2;
  return Math.round(bpm);
}

/** Render the cut with a short fade in and a fade out (short if it should loop). */
async function renderCut(buf: AudioBuffer, start: number, length: number, loop: boolean): Promise<AudioBuffer> {
  const sr = buf.sampleRate;
  const off = new OfflineAudioContext(buf.numberOfChannels, Math.ceil(length * sr), sr);
  const src = off.createBufferSource();
  src.buffer = buf;
  const g = off.createGain();
  const fadeOut = loop ? 0.35 : 1.6;
  g.gain.setValueAtTime(0, 0);
  g.gain.linearRampToValueAtTime(1, 0.08);
  g.gain.setValueAtTime(1, Math.max(0.1, length - fadeOut));
  g.gain.linearRampToValueAtTime(0, length);
  src.connect(g).connect(off.destination);
  src.start(0, start, length);
  return off.startRendering();
}

function toInt16(f: Float32Array) {
  const o = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) {
    const v = Math.max(-1, Math.min(1, f[i]));
    o[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return o;
}

export async function cutToWav(buf: AudioBuffer, start: number, length: number, loop: boolean): Promise<Blob> {
  const r = await renderCut(buf, start, length, loop);
  const ch = Math.min(2, r.numberOfChannels);
  const pcm = Array.from({ length: ch }, (_, i) => toInt16(r.getChannelData(i)));
  const frames = r.length;
  const view = new DataView(new ArrayBuffer(44 + frames * ch * 2));
  const w = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); view.setUint32(4, 36 + frames * ch * 2, true); w(8, "WAVE"); w(12, "fmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, ch, true);
  view.setUint32(24, r.sampleRate, true); view.setUint32(28, r.sampleRate * ch * 2, true);
  view.setUint16(32, ch * 2, true); view.setUint16(34, 16, true); w(36, "data"); view.setUint32(40, frames * ch * 2, true);
  let o = 44;
  for (let i = 0; i < frames; i++) for (let c = 0; c < ch; c++) { view.setInt16(o, pcm[c][i], true); o += 2; }
  return new Blob([view], { type: "audio/wav" });
}

export async function cutToMp3(buf: AudioBuffer, start: number, length: number, loop: boolean): Promise<Blob> {
  const { Mp3Encoder } = await import("@breezystack/lamejs");
  const r = await renderCut(buf, start, length, loop);
  const stereo = r.numberOfChannels > 1;
  const L = toInt16(r.getChannelData(0));
  const R = stereo ? toInt16(r.getChannelData(1)) : undefined;
  const enc = new Mp3Encoder(stereo ? 2 : 1, r.sampleRate, 192);
  const parts: Uint8Array[] = [];
  const block = 1152;
  for (let i = 0; i < L.length; i += block) {
    const chunk = R ? enc.encodeBuffer(L.subarray(i, i + block), R.subarray(i, i + block)) : enc.encodeBuffer(L.subarray(i, i + block));
    if (chunk.length) parts.push(new Uint8Array(chunk));
  }
  const end = enc.flush();
  if (end.length) parts.push(new Uint8Array(end));
  return new Blob(parts as BlobPart[], { type: "audio/mpeg" });
}

export function save(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/** Play a slice; returns a stop function. */
export function playSlice(buf: AudioBuffer, start: number, length: number, onTick: (t: number) => void, onEnd: () => void) {
  const c = audioCtx();
  void c.resume();
  const src = c.createBufferSource();
  src.buffer = buf;
  src.connect(c.destination);
  const t0 = c.currentTime;
  src.start(0, start, length);
  let raf = 0;
  const tick = () => {
    onTick(Math.min(length, c.currentTime - t0));
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  src.onended = () => {
    cancelAnimationFrame(raf);
    onEnd();
  };
  return () => {
    try { src.stop(); } catch {}
  };
}
