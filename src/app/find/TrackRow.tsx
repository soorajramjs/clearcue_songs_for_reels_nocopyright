"use client";

import { useEffect, useRef, useState } from "react";
import type { Track } from "@/lib/types";
import { bestCut, cutToMp3, cutToWav, loadBuffer, peaks, playSlice, save } from "@/lib/audio";

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 40);

export function TrackRow({ track, best, length, keyAt, loop, brief, refTitle }: { track: Track; best: boolean; length: number; keyAt: number; loop: boolean; brief: string; refTitle: string | null }) {
  const [buf, setBuf] = useState<AudioBuffer | null>(null);
  const [start, setStart] = useState(0);
  const [bars, setBars] = useState<number[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [head, setHead] = useState(0);
  const [menu, setMenu] = useState(false);
  const [working, setWorking] = useState<string | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let alive = true;
    loadBuffer(track.audio)
      .then((b) => {
        if (!alive) return;
        const s = bestCut(b, length, keyAt);
        setBuf(b);
        setStart(s);
        setBars(peaks(b, s, length));
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      stop.current?.();
    };
  }, [track.audio, length, keyAt]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [menu]);

  function toggle() {
    if (!buf) return;
    if (playing) {
      stop.current?.();
      return;
    }
    setPlaying(true);
    stop.current = playSlice(buf, start, length, setHead, () => {
      setPlaying(false);
      setHead(0);
    });
  }

  const credit = `Music: "${track.name}" by ${track.artist} (${track.page}), licensed under ${track.licence} (${track.licenceUrl})`;
  const base = `${slug(track.name)}-${slug(track.artist)}-${length}s`;

  async function act(kind: string) {
    setMenu(false);
    if (kind === "full") {
      window.open(track.download ?? track.page, "_blank", "noopener");
      return;
    }
    if (kind === "credit") {
      await navigator.clipboard.writeText(credit);
      setWorking("Credit line copied");
      setTimeout(() => setWorking(null), 1800);
      return;
    }
    if (kind === "licence") {
      const rec = [
        "CLEARCUE LICENCE RECORD",
        "",
        `Track:        ${track.name}`,
        `Artist:       ${track.artist}`,
        `Source:       ${track.page}`,
        `Licence:      ${track.licence}  ${track.licenceUrl}`,
        `Commercial:   allowed under this licence`,
        `Credit:       ${track.credit ? "required, use the line below" : "not required"}`,
        `Your cut:     ${length}s, starting at ${start.toFixed(2)}s of the original`,
        `Brief:        ${brief.slice(0, 200)}`,
        `Downloaded:   ${new Date().toISOString()}`,
        "",
        "Credit line:",
        credit,
        "",
        "Keep this file with your project. ClearCue checks the licence each track declares on Jamendo; it is not legal advice.",
      ].join("\n");
      save(new Blob([rec], { type: "text/plain" }), `${base}-licence.txt`);
      return;
    }
    if (!buf) return;
    setWorking(kind === "mp3" ? "Encoding MP3…" : "Preparing WAV…");
    try {
      const blob = kind === "mp3" ? await cutToMp3(buf, start, length, loop) : await cutToWav(buf, start, length, loop);
      save(blob, `${base}.${kind}`);
    } finally {
      setWorking(null);
    }
  }

  return (
    <div className="opt">
      <div>
        <div className="nm">
          <a href={track.page} target="_blank" rel="noopener noreferrer">{track.name}</a>
        </div>
        <div className="sp">{track.artist}</div>
        <div className="sp">{track.heard ? track.why : [track.speed && `${track.speed} tempo`, track.why].filter(Boolean).join(" · ")}</div>
        {refTitle && track.shares && track.shares.length > 0 && (
          <div className="shares" title={`What this track has in common with “${refTitle}”`}>
            {track.shares.map((x) => <span key={x}>{x}</span>)}
          </div>
        )}
        {best && <span className="rec">BEST FIT</span>}
      </div>
      <div className="wv">
        {bars ? (
          <svg viewBox="0 0 440 44" preserveAspectRatio="none" aria-label={`Waveform of the ${length}-second cut`}>
            {bars.map((v, i) => {
              const h = 2 + v * 40;
              const near = Math.abs(i / bars.length - keyAt / length) < 0.03;
              return <rect key={i} x={i * 4} y={22 - h / 2} width={2.2} height={h} fill={near ? "var(--blue)" : "var(--ink)"} />;
            })}
          </svg>
        ) : (
          <span className="load">{failed ? "Couldn't load audio" : "Finding the best cut…"}</span>
        )}
        {playing && <span className="playhead" style={{ left: `${(head / length) * 100}%` }} />}
      </div>
      <div className="go">
        <a className="lic" href={track.licenceUrl} target="_blank" rel="noopener noreferrer">
          {track.licence} · {track.credit ? "CREDIT" : "NO CREDIT"}
        </a>
        <div style={{ display: "flex", gap: 6 }}>
          <button className="btn" onClick={toggle} disabled={!buf} aria-label={playing ? "Stop" : "Play the cut"}>
            {playing ? "■" : "▶"}
          </button>
          <span className="dl" ref={box}>
            <button className="btn pri" onClick={() => setMenu(!menu)} disabled={!!working && working !== "Credit line copied"}>
              {working ?? "Download ▾"}
            </button>
            {menu && (
              <span className="menu">
                <button className="main" onClick={() => act("mp3")} disabled={!buf}>MP3 · cut to {length}s <small>ready for your reel</small></button>
                <button onClick={() => act("wav")} disabled={!buf}>WAV · cut to {length}s <small>for editors</small></button>
                <button onClick={() => act("full")}>MP3 · full track <small>{Math.floor(track.duration / 60)}:{String(track.duration % 60).padStart(2, "0")}</small></button>
                <button onClick={() => act("licence")}>Licence record <small>TXT</small></button>
                <button onClick={() => act("credit")}>Copy credit line <small>for caption</small></button>
              </span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
