"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { describe } from "@/lib/heard";
import type { Market } from "@/lib/types";
import type { TrendData } from "@/lib/insights";

type Song = TrendData["songs"][number];

const PLACE: Record<Market, string> = { in: "India", us: "the US" };

function Move({ s }: { s: Song }) {
  if (s.isNew) return <span className="mv new">NEW</span>;
  if (s.move === null || s.move === 0) return null;
  return <span className={`mv ${s.move > 0 ? "up" : "down"}`}>{s.move > 0 ? `▲ ${s.move}` : `▼ ${-s.move}`}</span>;
}

function Traits({ s, n = 3 }: { s: Song; n?: number }) {
  if (!s.heard) return null;
  const words = describe(s.heard).filter((w) => !w.endsWith("beat")).slice(0, n);
  return (
    <div className="tz">
      {words.map((w) => (
        <span key={w}>{w}</span>
      ))}
    </div>
  );
}

export function TrendingClient({ data, updated }: { data: Record<Market, TrendData>; updated: string | null }) {
  const [market, setMarket] = useState<Market>("in");
  const [lang, setLang] = useState("All");
  const [playing, setPlaying] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const d = data[market];
  const songs = d.songs.filter((s) => lang === "All" || (s.lang ?? "Other") === lang);
  const top = lang === "All" ? songs.slice(0, 3) : [];
  const rest = lang === "All" ? songs.slice(3) : songs;
  const date = updated ? new Date(updated).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : null;

  function play(s: Song) {
    if (!s.preview) return;
    const a = (audio.current ??= new Audio());
    if (playing === s.id) {
      a.pause();
      setPlaying(null);
      return;
    }
    a.src = s.preview;
    a.onended = () => setPlaying(null);
    void a.play();
    setPlaying(s.id);
  }

  const like = (s: Song) => `/find?like=${market}:${s.id}`;

  const PlayBtn = ({ s }: { s: Song }) =>
    s.preview ? (
      <button className={`pp ${playing === s.id ? "on" : ""}`} onClick={() => play(s)} aria-label={playing === s.id ? `Pause ${s.title}` : `Play a preview of ${s.title}`}>
        {playing === s.id ? "❚❚" : "▶"}
      </button>
    ) : null;

  return (
    <main className="tr">
      <section className="tr-hero">
        <div className="tr-top">
          <span className="kick">Trending{date ? ` · updated ${date}` : ""}</span>
          <div className="mk">
            {(["in", "us"] as Market[]).map((m) => (
              <button key={m} className={market === m ? "on" : ""} onClick={() => { setMarket(m); setLang("All"); }}>
                {m === "in" ? "India" : "United States"}
              </button>
            ))}
          </div>
        </div>
        <h1>
          What {PLACE[market]} is
          <br />
          playing right now.
        </h1>
        <p>Apple Music&apos;s 50 most-played songs, listened to by ClearCue every morning. Hear a preview, see what makes each one tick, and find cleared music with the same feel.</p>
      </section>

      {d.insights.length > 0 && (
        <section className="ins">
          {d.insights.map((x) => (
            <div key={x.label} className={`in-c ${x.tone}`}>
              <div className={`ib ${/^[\d%.]+$/.test(x.big) ? "" : "w"}`}>{x.big.replace("/", "/\u200b")}</div>
              <div className="il">{x.label}</div>
              <div className="inote">{x.note}</div>
            </div>
          ))}
        </section>
      )}

      {d.movers && (d.movers.climbers.length > 0 || d.movers.entries.length > 0) && (
        <section className="movers">
          {d.movers.climbers.length > 0 && (
            <div>
              <h3>Climbing</h3>
              {d.movers.climbers.map((s) => (
                <div key={s.id} className="mvr"><b>#{s.rank}</b> {s.title} <Move s={s} /></div>
              ))}
            </div>
          )}
          {d.movers.entries.length > 0 && (
            <div>
              <h3>New this time</h3>
              {d.movers.entries.map((s) => (
                <div key={s.id} className="mvr"><b>#{s.rank}</b> {s.title} <span className="mv new">NEW</span></div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="tr-filter">
        {["All", ...d.langs.map((l) => l.name)].map((l) => (
          <button key={l} className={`chip ${lang === l ? "on" : ""}`} onClick={() => setLang(l)}>
            {l}
            {l !== "All" && <small> {d.langs.find((x) => x.name === l)?.n}</small>}
          </button>
        ))}
      </div>

      {top.length > 0 && (
        <section className="podium">
          {top.map((s) => (
            <article key={s.id} className={`pod p${s.rank}`}>
              <div className="pc">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.image.replace("300x300", "600x600")} alt="" />
                <PlayBtn s={s} />
              </div>
              <div className="pb">
                <div className="pr">{s.rank}</div>
                <div className="pt">
                  <h2>{s.title}</h2>
                  <div className="pa">{s.artist}</div>
                  <div className="row-m">
                    {s.lang && <span className="lang">{s.lang.toUpperCase()}</span>}
                    <Move s={s} />
                  </div>
                  <Traits s={s} n={4} />
                  <Link className="like" href={like(s)}>Find music like this →</Link>
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      <section className="tr-grid">
        {rest.map((s) => (
          <article key={s.id} className="tc">
            <div className="cov">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img loading="lazy" src={s.image} alt="" />
              <span className="rk">#{s.rank}</span>
              <PlayBtn s={s} />
            </div>
            <div className="t">{s.title}</div>
            <div className="a">{s.artist}</div>
            <div className="row-m">
              {s.lang && <span className="lang">{s.lang.toUpperCase()}</span>}
              <Move s={s} />
            </div>
            <Traits s={s} />
            <Link className="like" href={like(s)}>Music like this →</Link>
          </article>
        ))}
      </section>

      {d.reelReady.length > 0 && (
        <section className="ready">
          <div>
            <h3>Easy to cut a reel to</h3>
            <p>A steady beat between 88 and 128 BPM, the pocket most reel edits sit in. Pick one to find cleared music with the same groove.</p>
          </div>
          <div className="ready-list">
            {d.reelReady.map((s) => (
              <Link key={s.id} href={like(s)} className="rr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.image} alt="" />
                <span>
                  <b>{s.title}</b>
                  <small>{s.heard?.bpm} BPM · {s.artist}</small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="srcline">Apple Music most-played, {PLACE[market]} · refreshed every morning · previews from Apple · analysis by ClearCue. You never get the original song, only cleared music with the same feel.</div>
    </main>
  );
}
