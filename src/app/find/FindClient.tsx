"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ChartSong, Direction, Heard, Like, Market, Track } from "@/lib/types";
import { describe } from "@/lib/heard";
import { TrackRow } from "./TrackRow";
import { estimateBpm, loadBuffer } from "@/lib/audio";

const LAYERS = {
  register: { title: "Brand register · sets the energy ceiling", options: ["Luxury", "Mass", "Youth", "Wellness"] },
  occasion: { title: "Occasion · adds the colour", options: ["Everyday", "Festive", "Romance", "Sport"] },
  purpose: { title: "Purpose · sets the shape", options: ["Launch", "Offer", "Story", "Tutorial"] },
} as const;
type LayerKey = keyof typeof LAYERS;

const toSec = (s: string) => {
  const m = s.trim().match(/^(\d+):(\d{1,2})$/);
  return m ? +m[1] * 60 + +m[2] : Number(s) || 0;
};
const fmt = (n: number) => `0:${String(Math.round(n)).padStart(2, "0")}`;

interface Result {
  direction: Direction;
  searched: Direction;
  tracks: Track[];
  matchedBy: "sound" | "tags";
  likeHeard: Heard | null;
  error?: string;
}

function HeardLine({ title, genre, heard }: { title: string; genre: string | null; heard: Heard }) {
  return (
    <div className="heard">
      <span className="hk">What we heard in “{title}”</span>
      <span className="hv">{[genre, ...describe(heard)].filter(Boolean).join(" · ")}</span>
      <span className="hn">Same feel, never the same tune.</span>
    </div>
  );
}

export function FindClient({ charts }: { charts: Record<Market, ChartSong[]> }) {
  const [brief, setBrief] = useState("");
  const [length, setLength] = useState(30);
  const [keyText, setKeyText] = useState("0:20");
  // Arriving from the Trending page: /find?like=in:<apple id> presets the sound reference.
  const params = useSearchParams();
  const preset = useMemo(() => {
    const [m, id] = (params.get("like") ?? "").split(":");
    if (m !== "in" && m !== "us") return null;
    const s = charts[m].find((x) => x.id === id);
    return s ? { id: s.id, market: m as Market, title: s.title, artist: s.artist, genre: s.genre, bpm: s.heard?.bpm ?? null, rank: s.rank, heard: s.heard, lang: s.lang } : null;
  }, [params, charts]);
  const [market, setMarket] = useState<Market>(preset?.market ?? "in");
  const [loop, setLoop] = useState(true);
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [like, setLike] = useState<(Like & { rank: number; market: Market; heard?: Heard; lang: string | null }) | null>(preset);
  const [liking, setLiking] = useState<number | null>(null);
  const [lang, setLang] = useState("All");
  const [more, setMore] = useState(false);

  const key = Math.min(Math.max(1, toSec(keyText)), length - 1);

  async function run(opts: { layers?: Partial<Record<LayerKey, string>>; like?: Like | null } = {}) {
    if (!brief.trim()) {
      setErr("Write a line about your reel first.");
      return;
    }
    setBusy(true);
    setErr(null);
    const d = res?.direction;
    const layers = opts.layers && d
      ? { register: d.register, occasion: d.occasion, purpose: d.purpose, why: d.why, source: d.source, tags: d.source === "ai" ? d.tags : [], ...opts.layers }
      : undefined;
    try {
      const r = await fetch("/api/match", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief, length, layers, like: opts.like === undefined ? like : opts.like }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || "Something went wrong.");
      setRes(j);
      setMore(false);
      if (j.error) setErr(j.error);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function pickLike(song: ChartSong) {
    if (like?.rank === song.rank && like.market === market) {
      setLike(null);
      if (res) run({ like: null });
      return;
    }
    setLiking(song.rank);
    // Analysed songs come with what we heard; otherwise estimate the tempo here.
    let bpm: number | null = song.heard?.bpm ?? null;
    if (!song.heard) {
      try {
        if (song.preview) bpm = estimateBpm(await loadBuffer(song.preview));
      } catch {
        /* tempo is a bonus; genre alone still steers the search */
      }
    }
    const l: Like = { id: song.id, market, title: song.title, artist: song.artist, genre: song.genre, bpm };
    setLike({ ...l, rank: song.rank, market, heard: song.heard, lang: song.lang });
    setLiking(null);
    if (brief.trim()) {
      await run({ like: l });
      document.getElementById("tracks")?.scrollIntoView({ behavior: "smooth" });
    }
  }

  const songs = charts[market];
  const langs = useMemo(() => ["All", ...new Set(songs.map((s) => s.lang).filter(Boolean) as string[])], [songs]);
  const shown = songs.filter((s) => lang === "All" || s.lang === lang).slice(0, 14);

  const d = res?.direction;
  const s = res?.searched;
  const tracks = res?.tracks ?? [];
  const visible = more ? tracks : tracks.slice(0, 3);

  return (
    <main>
      <section className="brief">
        <div className="kick">Step 1 · Your brief</div>
        <textarea
          rows={2}
          value={brief}
          onChange={(e) => setBrief(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) run();
          }}
          placeholder="e.g. Launching a luxury skincare gift set for Diwali. Slow, elegant shots, product reveal at the end."
          aria-label="What is your reel about?"
        />
        <div className="row">
          <span className="lbl">Length</span>
          <div className="opts">
            {[15, 30, 60].map((n) => (
              <button key={n} className={length === n ? "on" : ""} onClick={() => setLength(n)}>
                {n}s
              </button>
            ))}
          </div>
          <span className="lbl">Product moment at</span>
          <input className="m km" value={keyText} onChange={(e) => setKeyText(e.target.value)} aria-label="Product moment, in seconds" />
          <label className="tick">
            <input type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} /> Clean loop ending
          </label>
          <button className="btn acc big" style={{ marginLeft: "auto" }} disabled={busy} onClick={() => run()}>
            {busy ? "Finding…" : "Find music"}
          </button>
        </div>
        {like && !res && (
          <div className="preset">
            Sound reference: <b>“{like.title}”</b> by {like.artist}. Write your brief and press Find music.
            <button onClick={() => setLike(null)} aria-label="Remove the sound reference">✕</button>
          </div>
        )}
        {err && <div className="notice">{err}</div>}
      </section>

      {d && s && (
        <section className="dir">
          <div className="kick">
            Step 2 · The music direction we read from your brief
            <span className="src-tag">{d.source === "ai" ? "read with AI" : "read by rules"}</span>
            <span className="edit">tap any option to change it</span>
          </div>
          <div className="layers">
            {(Object.keys(LAYERS) as LayerKey[]).map((k) => (
              <div className="layer" key={k}>
                <div className="lt">{LAYERS[k].title}</div>
                <div className="lv">{d[k]}</div>
                <div className="lw">
                  {d.why[k].length ? (
                    <>
                      from <b>“{d.why[k].join("”, “")}”</b>
                    </>
                  ) : (
                    "default: the brief didn't say otherwise"
                  )}
                </div>
                <div className="alts">
                  {LAYERS[k].options
                    .filter((o) => o !== d[k])
                    .map((o) => (
                      <button key={o} disabled={busy} onClick={() => run({ layers: { [k]: o } })}>
                        {o}
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </div>
          <div className="recipe">
            <div><small>Tempo</small><b className="m">{s.tempo[0]}–{s.tempo[1]} BPM</b></div>
            <div><small>Energy</small><b>{d.energy}</b></div>
            <div><small>Lead sound</small><b>{d.lead}</b></div>
            <div><small>Accent</small><b>{d.accent}</b></div>
            <div><small>Key</small><b>{d.key}</b></div>
            <div><small>Shape</small><b>{d.shape}</b></div>
            {res?.matchedBy === "sound" ? (
              <div><small>Matched by</small><b>How each track sounds</b></div>
            ) : (
              <div><small>Searching for</small><b className="m">{s.tags.slice(0, 5).join(" · ")}</b></div>
            )}
          </div>
        </section>
      )}

      {res && (
        <section className="res" id="tracks">
          <div className="kick">
            Step 3 · Your tracks, cut to {length}s
            {like && (
              <button className="likebadge" onClick={() => { setLike(null); run({ like: null }); }}>
                Re-tuned to sound like “{like.title}” ✕
              </button>
            )}
          </div>
          {like?.heard && <HeardLine title={like.title} genre={like.lang} heard={like.heard} />}
          {tracks.length === 0 ? (
            <div className="empty">{res.error ?? "Nothing cleared matched this direction. Try changing one of the options above."}</div>
          ) : (
            <div className="tl">
              <div className="ruler">
                <span>TRACK</span>
                <div className="ticks">
                  {Array.from({ length: length / 5 + 1 }, (_, i) => (
                    <span key={`s${i}`} style={{ left: `${((i * 5) / length) * 100}%` }}>
                      {i % 2 === 0 || length <= 15 ? fmt(i * 5) : ""}
                    </span>
                  ))}
                  {Array.from({ length: length / 5 + 1 }, (_, i) => (
                    <i key={`t${i}`} style={{ left: `${((i * 5) / length) * 100}%` }} />
                  ))}
                </div>
                <span style={{ textAlign: "right" }}>LICENCE</span>
              </div>
              {visible.map((t, i) => (
                <TrackRow key={t.id + length + key} track={t} best={i === 0} length={length} keyAt={key} loop={loop} brief={brief} refTitle={like?.title ?? null} />
              ))}
              <div className="key" style={{ left: `calc(190px + (100% - 380px) * ${key / length})` }}>
                <span>PRODUCT MOMENT {fmt(key)}</span>
              </div>
            </div>
          )}
          {tracks.length > 3 && (
            <button className="btn" style={{ marginTop: 12 }} onClick={() => setMore(!more)}>
              {more ? "Show top 3" : `Show ${tracks.length - 3} more`}
            </button>
          )}
        </section>
      )}

      <section className="trend">
        <div className="tr-h">
          <div>
            <h3>Want it to sound like something trending?</h3>
            <p>Pick a chart song. We listen to its preview, then find cleared tracks with the same feel: tempo, key, groove and sound. Never the same tune, never the original.</p>
          </div>
          <div className="chips">
            {(["in", "us"] as Market[]).map((m) => (
              <button key={m} className={`chip ${market === m ? "on" : ""}`} onClick={() => { setMarket(m); setLang("All"); }}>
                {m === "in" ? "India" : "United States"}
              </button>
            ))}
          </div>
        </div>
        <div className="chips" style={{ marginBottom: 12 }}>
          {langs.map((l) => (
            <button key={l} className={`chip ${lang === l ? "on" : ""}`} onClick={() => setLang(l)}>
              {l}
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <div className="empty">The charts couldn&apos;t be loaded right now.</div>
        ) : (
          <div className="shelf">
            {shown.map((x) => {
              const picked = like?.rank === x.rank && like.market === market;
              return (
                <button key={x.id} className={`tile ${picked ? "picked" : ""}`} onClick={() => pickLike(x)} title={`Sound like ${x.title}`}>
                  <div className="cov">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img loading="lazy" src={x.image} alt="" />
                    <span className="rk">#{x.rank}</span>
                    <span className="pl">{liking === x.rank ? "…" : picked ? "✓" : "♪"}</span>
                  </div>
                  <div className="t">{x.title}</div>
                  <div className="a">{x.artist}</div>
                  {x.lang && <span className="lang">{x.lang.toUpperCase()}</span>}
                </button>
              );
            })}
          </div>
        )}
        {like?.heard && like.market === market && <HeardLine title={like.title} genre={like.lang} heard={like.heard} />}
        <div className="srcline">Apple Music most-played · refreshed daily{!brief.trim() && " · write your brief first, then pick a song"}</div>
      </section>
    </main>
  );
}
