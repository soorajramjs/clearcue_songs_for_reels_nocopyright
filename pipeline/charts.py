"""Daily: this week's Apple Music charts (India, US), each song listened to once.

For every chart song we keep what we heard (tempo, key, bass, drums, style, mood,
lead sound) and its CLAP fingerprint. The 30-second preview is analysed and thrown
away; no audio is stored. Songs already analysed are reused, so a daily run only
listens to new entries.

    python pipeline/charts.py
"""
from __future__ import annotations

import sys
from datetime import datetime, timezone

from common import DATA, LABEL_NAMES, Clap, Labeller, decode, heard, http, http_json, load_json, pack, relabel, save_json

OUT = DATA / "charts.json"
HISTORY = DATA / "history.json"
MARKETS = ["in", "us"]


def feed(market: str) -> list[dict]:
    items = http_json(f"https://rss.marketingtools.apple.com/api/v2/{market}/music/most-played/50/songs.json")["feed"]["results"]
    ids = ",".join(i["id"] for i in items)
    look = http_json(f"https://itunes.apple.com/lookup?id={ids}&country={market}&entity=song")["results"]
    previews = {str(r["trackId"]): r.get("previewUrl") for r in look if r.get("trackId")}
    songs = []
    for n, i in enumerate(items):
        genre = next((g["name"] for g in i.get("genres", []) if g["name"] != "Music"), "Music")
        songs.append({
            "rank": n + 1,
            "id": i["id"],
            "title": i["name"].split(" (From")[0].split(" (feat")[0],
            "artist": i["artistName"],
            "genre": genre,
            "image": i["artworkUrl100"].replace("100x100", "300x300"),
            "url": i["url"],
            "preview": previews.get(i["id"]),
        })
    return songs


def main() -> int:
    old = load_json(OUT, {"markets": {}})
    known = {s["id"]: s for m in old.get("markets", {}).values() for s in m if s.get("emb")}
    clap = Clap()
    labeller = Labeller(clap)
    out: dict[str, list[dict]] = {}
    fresh = 0
    for market in MARKETS:
        try:
            songs = feed(market)
        except Exception as e:  # keep yesterday's chart rather than an empty one
            print(f"[{market}] feed failed: {e}", file=sys.stderr)
            out[market] = old.get("markets", {}).get(market, [])
            continue
        for s in songs:
            prev = known.get(s["id"])
            if prev:
                s["heard"], s["emb"] = prev["heard"], prev["emb"]
                relabel(s, labeller)
                continue
            if not s["preview"]:
                continue
            try:
                y = decode(http(s["preview"]))
                emb = clap.track(y)
                s["heard"], s["emb"] = heard(y, emb, labeller), pack(emb)
                known[s["id"]] = s
                fresh += 1
                print(f"[{market}] #{s['rank']} {s['title']}: {s['heard']['bpm']} BPM, {s['heard']['key']}")
            except Exception as e:
                print(f"[{market}] #{s['rank']} {s['title']} skipped: {e}", file=sys.stderr)
        out[market] = songs
    save_json(OUT, {"updated": datetime.now(timezone.utc).isoformat(timespec="minutes"), "labels": LABEL_NAMES, "markets": out})

    # A short daily history (ids in rank order) so the site can show climbers and new entries.
    today = datetime.now(timezone.utc).date().isoformat()
    hist = load_json(HISTORY, {"days": []})
    days = [d for d in hist.get("days", []) if d.get("date") != today]
    days.append({"date": today, **{m: [s["id"] for s in out.get(m, [])] for m in MARKETS}})
    save_json(HISTORY, {"days": sorted(days, key=lambda d: d["date"])[-28:]})
    print(f"charts: {sum(len(v) for v in out.values())} songs, {fresh} newly analysed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
