import { cacheLife } from "next/cache";
import type { ChartSong, Market } from "./types";
import { analysedCharts } from "./sound";

/** Apple's genre names -> the language/feel label we show. */
const LANG: Record<string, string> = {
  Bollywood: "Hindi",
  Tamil: "Tamil",
  Telugu: "Telugu",
  Punjabi: "Punjabi",
  "Indian Pop": "Indian pop",
  "Regional Indian": "Regional",
  "Hip-Hop/Rap": "Hip-hop",
  Pop: "Pop",
  Country: "Country",
  Latin: "Latin",
  "Música Mexicana": "Latin",
  "Urbano latino": "Latin",
  Holiday: "Holiday",
  "R&B/Soul": "R&B",
  Rock: "Rock",
  Dance: "Dance",
};

interface FeedItem {
  id: string;
  name: string;
  artistName: string;
  url: string;
  artworkUrl100: string;
  genres: { name: string }[];
}

/**
 * This week's most-played songs on Apple Music, with 30-second preview links.
 * Cached for a day: the charts refresh themselves, nothing to push.
 */
export async function getCharts(market: Market): Promise<ChartSong[]> {
  "use cache";
  cacheLife("days");
  // Charts listened to by the daily job (pipeline/charts.py) come first: they carry what we heard.
  const analysed = analysedCharts(market);
  if (analysed) return analysed.map((s) => ({ ...s, lang: LANG[s.genre] ?? null }));
  try {
    const feed = await fetch(`https://rss.marketingtools.apple.com/api/v2/${market}/music/most-played/50/songs.json`);
    if (!feed.ok) return [];
    const items: FeedItem[] = (await feed.json()).feed.results;

    // One lookup call returns preview links for all 50 songs.
    const previews = new Map<string, string>();
    const look = await fetch(`https://itunes.apple.com/lookup?id=${items.map((i) => i.id).join(",")}&country=${market}&entity=song`);
    if (look.ok) {
      for (const r of (await look.json()).results as { trackId: number; previewUrl?: string }[]) {
        if (r.previewUrl) previews.set(String(r.trackId), r.previewUrl);
      }
    }

    return items.map((i, n) => {
      const genre = i.genres.find((g) => g.name !== "Music")?.name ?? "Music";
      return {
        rank: n + 1,
        id: i.id,
        title: i.name.split(" (From")[0].split(" (feat")[0],
        artist: i.artistName,
        genre,
        lang: LANG[genre] ?? null,
        image: i.artworkUrl100.replace("100x100", "300x300"),
        url: i.url,
        preview: previews.get(i.id) ?? null,
      };
    });
  } catch {
    return [];
  }
}
