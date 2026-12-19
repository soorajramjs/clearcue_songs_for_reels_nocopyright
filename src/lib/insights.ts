import historyFile from "@/data/history.json";
import type { ChartSong, Market } from "./types";

/*
 * Plain-language notes on a chart, worked out from what the daily job heard.
 * No AI: every sentence is a template over counts, so every number can be checked.
 */

type Day = { date: string } & Partial<Record<Market, string[]>>;
const days = ((historyFile as unknown as { days: Day[] }).days ?? []).slice().sort((a, b) => a.date.localeCompare(b.date));

export interface Move {
  /** places gained since the previous snapshot (negative = fell); null if no previous day */
  move: number | null;
  isNew: boolean;
  /** days seen on the chart in the stored history */
  days: number;
}

export interface Insight {
  big: string;
  label: string;
  note: string;
  tone: "sun" | "coral" | "ink" | "blue" | "paper";
}

export interface TrendData {
  market: Market;
  songs: (ChartSong & Move)[];
  insights: Insight[];
  langs: { name: string; n: number }[];
  movers: { climbers: (ChartSong & Move)[]; entries: (ChartSong & Move)[] } | null;
  reelReady: (ChartSong & Move)[];
  since: string | null;
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};
const pct = (n: number, d: number) => (d ? Math.round((100 * n) / d) : 0);

function stats(songs: ChartSong[]) {
  const h = songs.map((s) => s.heard).filter(Boolean) as NonNullable<ChartSong["heard"]>[];
  const keyed = h.filter((x) => x.keyConf >= 0.7);
  const leads = new Map<string, number>();
  for (const x of h) for (const l of x.lead) leads.set(l, (leads.get(l) ?? 0) + 1);
  const topLead = [...leads.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  return {
    n: h.length,
    bpm: median(h.map((x) => x.bpm)),
    minor: pct(keyed.filter((x) => x.mode === "minor").length, keyed.length),
    bass: pct(h.filter((x) => x.bass >= 0.55).length, h.length),
    drums: pct(h.filter((x) => x.perc >= 0.36).length, h.length),
    rap: pct(h.filter((x) => x.voice.includes("rap")).length, h.length),
    topLead,
  };
}

export function trend(market: Market, songs: ChartSong[], other: ChartSong[]): TrendData {
  const today = days.at(-1);
  const prev = days.length > 1 ? days.at(-2) : undefined;
  const prevRank = new Map((prev?.[market] ?? []).map((id, i) => [id, i + 1]));
  const seen = (id: string) => days.filter((d) => d[market]?.includes(id)).length;

  const withMove = songs.map((s) => {
    const was = prevRank.get(s.id);
    return { ...s, move: prev ? (was ? was - s.rank : null) : null, isNew: !!prev && !was, days: seen(s.id) };
  });

  const st = stats(songs);
  const ot = stats(other);
  const place = market === "in" ? "India" : "the US";
  const otherPlace = market === "in" ? "the US" : "India";

  const langCount = new Map<string, number>();
  for (const s of songs) langCount.set(s.lang ?? "Other", (langCount.get(s.lang ?? "Other") ?? 0) + 1);
  const langs = [...langCount.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  const named = langs.filter((l) => l.name !== "Other");

  const insights: Insight[] = [];
  if (st.n) {
    const feel = st.bpm < 90 ? "laid-back" : st.bpm < 110 ? "mid-tempo" : st.bpm < 128 ? "upbeat" : "fast";
    insights.push({
      big: `${st.bpm}`,
      label: "BPM, the typical tempo",
      note: `${place}'s top 50 is ${feel} right now. ${ot.n ? `${otherPlace[0].toUpperCase() + otherPlace.slice(1)} sits at ${ot.bpm}.` : ""}`.trim(),
      tone: "sun",
    });
    insights.push({
      big: `${st.minor}%`,
      label: "in a minor key",
      note: st.minor >= 60 ? "Moody is mainstream: most hits lean dark or bittersweet." : st.minor <= 40 ? "Bright, major-key songs lead the chart." : "An even split between bright and moody.",
      tone: "coral",
    });
    if (st.topLead) {
      insights.push({
        big: st.topLead[0],
        label: "the sound that stands out most",
        note: `${st.topLead[1]} of ${st.n} songs feature it more than typical music does. ${st.bass >= 40 ? `${st.bass}% also carry heavy bass.` : ""}`.trim(),
        tone: "ink",
      });
    }
    if (named.length) {
      insights.push({
        big: named[0].name,
        label: "leads the languages",
        note: named.slice(0, 4).map((l) => `${l.name} ${l.n}`).join(" · "),
        tone: "paper",
      });
    }
    insights.push({
      big: `${st.drums}%`,
      label: "drum-led",
      note: `${st.rap}% have rap vocals${ot.n ? `, against ${ot.rap}% in ${otherPlace}` : ""}.`,
      tone: "blue",
    });
  }

  const movers = prev
    ? {
        climbers: withMove.filter((s) => (s.move ?? 0) >= 3).sort((a, b) => (b.move ?? 0) - (a.move ?? 0)).slice(0, 5),
        entries: withMove.filter((s) => s.isNew).slice(0, 5),
      }
    : null;

  // Easy to cut a reel to: a steady beat in the 88-128 BPM pocket that most reel edits sit in.
  const reelReady = withMove
    .filter((s) => s.heard && s.heard.bpm >= 88 && s.heard.bpm <= 128 && s.heard.perc >= 0.26)
    .slice(0, 8);

  return { market, songs: withMove, insights, langs, movers, reelReady, since: today?.date ?? null };
}
