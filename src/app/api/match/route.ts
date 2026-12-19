import { readBriefWithAI } from "@/lib/ai";
import { applyLike, compose, readBrief, OCCASIONS, PURPOSES, REGISTERS } from "@/lib/direction";
import { searchTracks } from "@/lib/jamendo";
import { chartSong, hasIndex, matchBySound } from "@/lib/sound";
import type { Direction, Heard, Like, Market, Occasion, Purpose, Register } from "@/lib/types";

interface Body {
  brief?: string;
  length?: number;
  /** set when the user taps a different chip: skip reading the brief again */
  layers?: { register: Register; occasion: Occasion; purpose: Purpose; why: Direction["why"]; source: Direction["source"]; tags?: string[] };
  like?: Like | null;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Body;
  const brief = (body.brief ?? "").trim().slice(0, 1500);
  const length = [15, 30, 60].includes(Number(body.length)) ? Number(body.length) : 30;
  if (!brief && !body.layers) return Response.json({ error: "Write a line about your reel first." }, { status: 400 });

  let dir: Direction;
  const L = body.layers;
  if (L && L.register in REGISTERS && L.occasion in OCCASIONS && L.purpose in PURPOSES) {
    dir = compose(L.register, L.occasion, L.purpose, L.why, L.source, L.source === "ai" ? (L.tags ?? []).filter((t) => /^[a-z ]{2,20}$/.test(t)).slice(0, 4) : []);
  } else {
    dir = (await readBriefWithAI(brief)) ?? readBrief(brief);
  }

  // The chart song picked as a sound reference, with what we heard in it.
  const like = body.like ?? null;
  const market: Market | null = like?.market === "in" || like?.market === "us" ? like.market : null;
  const ref = like?.id && market ? chartSong(market, String(like.id)) : null;
  const likeHeard: Heard | null = ref?.heard ?? null;
  const likeForTags: Like | null = like ? { ...like, bpm: likeHeard?.bpm ?? like.bpm } : null;
  const searchDir = likeForTags ? applyLike(dir, likeForTags) : dir;

  // 1. By sound: the listening index built by pipeline/ (no API call at request time).
  if (hasIndex()) {
    const { tracks } = matchBySound(dir, length, ref && market ? { market, id: ref.id } : null);
    return Response.json({ direction: dir, searched: searchDir, tracks, matchedBy: "sound", likeHeard });
  }

  // 2. Fallback until the index exists: Jamendo's tags, live.
  try {
    const tracks = await searchTracks(searchDir, length);
    return Response.json({ direction: dir, searched: searchDir, tracks, matchedBy: "tags", likeHeard });
  } catch (e) {
    const error =
      e instanceof Error && e.message === "NO_KEY"
        ? "The music catalogue isn't connected yet: add JAMENDO_CLIENT_ID (see docs/setup.md)."
        : "The music catalogue is busy. Try again in a minute.";
    return Response.json({ direction: dir, searched: searchDir, tracks: [], matchedBy: "tags", likeHeard, error });
  }
}
