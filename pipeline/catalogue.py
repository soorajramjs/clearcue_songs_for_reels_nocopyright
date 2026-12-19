"""Weekly: build ClearCue's listening index of Jamendo tracks that allow commercial use.

Only CC BY and CC0 tracks are kept (no NC, ND or SA). For each new track we listen to
three 10-second slices (30%, 50%, 70% in) with HTTP range requests, so whole songs
are never downloaded, and store what we heard plus a CLAP fingerprint.
Tracks already indexed are kept, so later runs only listen to new ones.

    JAMENDO_CLIENT_ID=... python pipeline/catalogue.py
Env: CATALOGUE_MAX (default 3000 tracks), NEW_PER_RUN (default 800).
"""
from __future__ import annotations

import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timezone

import numpy as np

from common import DATA, LABEL_NAMES, SR, UA, Clap, Labeller, decode, heard, http_json, load_json, pack, relabel, save_json

OUT = DATA / "catalogue.json"
MAX = int(os.environ.get("CATALOGUE_MAX", 3000))
NEW_PER_RUN = int(os.environ.get("NEW_PER_RUN", 800))
SWEEP = [
    "pop", "hiphop", "electronic", "dance", "ambient", "chillout", "lounge", "cinematic", "soundtrack",
    "acoustic", "piano", "guitar", "rock", "indie", "folk", "world", "indian", "latin", "reggae",
    "jazz", "funk", "classical", "corporate", "happy", "romantic", "epic", "festive", "christmas", "lofi",
]
BYTES_PER_SEC = 12000  # mp31 is 96 kbps


def licence(url: str) -> tuple[bool, str, bool]:
    u = (url or "").lower()
    if "publicdomain" in u or "/zero/" in u:
        return True, "CC0", False
    m = re.search(r"licenses/([a-z-]+)/([\d.]+)", u)
    if not m or m.group(1) != "by":
        return False, "", True
    return True, f"CC BY {m.group(2)}", True


def api(client: str, **params) -> list[dict]:
    q = urllib.parse.urlencode({
        "client_id": client, "format": "json", "limit": 200, "include": "musicinfo licenses",
        "audioformat": "mp31", "audiodlformat": "mp32", "ccnc": "false", "ccnd": "false", "ccsa": "false",
        "durationbetween": "40_480", **params,
    })
    j = http_json(f"https://api.jamendo.com/v3.0/tracks/?{q}")
    if j.get("headers", {}).get("status") != "success":
        raise RuntimeError(j.get("headers", {}).get("error_message", "jamendo error"))
    return j["results"]


def slice_audio(url: str, duration: float) -> np.ndarray:
    """Three 10 s slices via range requests; falls back to the whole file."""
    span = 11 * BYTES_PER_SEC + 4096
    parts = []
    for frac in (0.3, 0.5, 0.7):
        start = int(frac * duration * BYTES_PER_SEC)
        req = urllib.request.Request(url, headers={**UA, "Range": f"bytes={start}-{start + span}"})
        with urllib.request.urlopen(req, timeout=40) as r:
            data = r.read()
            if r.status == 200:  # server ignored the range: we have the whole file
                y = decode(data, fmt="mp3")
                n = len(y)
                return np.concatenate([y[int(f * n): int(f * n) + SR * 10] for f in (0.3, 0.5, 0.7)])
        parts.append(decode(data, fmt="mp3")[: SR * 10])
    return np.concatenate(parts)


def main() -> int:
    client = os.environ.get("JAMENDO_CLIENT_ID")
    if not client:
        print("JAMENDO_CLIENT_ID is not set; nothing to do.", file=sys.stderr)
        return 1
    old = load_json(OUT, {"tracks": []})
    index = {t["id"]: t for t in old.get("tracks", [])}

    # One queue per genre, then take one from each in turn, so a partial run is still varied.
    queues: list[list[dict]] = []
    for tag in SWEEP:
        q: list[dict] = []
        for page in range(2):
            try:
                q += api(client, fuzzytags=tag, order="popularity_total", offset=page * 200)
            except Exception as e:
                print(f"sweep {tag}/{page}: {e}", file=sys.stderr)
        queues.append(q)
    seen: dict[str, dict] = {}
    for i in range(max(map(len, queues), default=0)):
        for q in queues:
            if i < len(q):
                seen.setdefault(q[i]["id"], q[i])
    print(f"sweep: {len(seen)} candidate tracks", flush=True)

    clap = labeller = None
    added = 0
    for t in seen.values():
        ok, label, credit = licence(t.get("license_ccurl", ""))
        if t["id"] in index:
            if not ok:  # licence changed: drop it
                index.pop(t["id"])
            continue
        if not ok or t.get("audiodownload_allowed") is False or not t.get("audio"):
            continue
        if len(index) >= MAX or added >= NEW_PER_RUN:
            break
        try:
            if clap is None:
                clap = Clap()
                labeller = Labeller(clap)
            y = slice_audio(t["audio"], float(t["duration"]))
            if len(y) < SR * 8:
                continue
            emb = clap.track(y)
            mi = t.get("musicinfo") or {}
            tags = mi.get("tags") or {}
            index[t["id"]] = {
                "id": t["id"], "name": t["name"], "artist": t["artist_name"], "duration": int(t["duration"]),
                "audio": t["audio"], "download": t.get("audiodownload") or None, "page": t["shareurl"],
                "image": t.get("image", ""), "licenceUrl": t["license_ccurl"], "licence": label, "credit": credit,
                "tags": list(dict.fromkeys(x.lower() for x in tags.get("genres", []) + tags.get("instruments", []) + tags.get("vartags", [])))[:8],
                "speed": mi.get("speed"), "vocal": mi.get("vocalinstrumental"),
                "heard": heard(y, emb, labeller), "emb": pack(emb),
            }
            added += 1
            if added % 25 == 0:
                print(f"  {added} new ({len(index)} total)", flush=True)
                save_json(OUT, {"updated": datetime.now(timezone.utc).isoformat(timespec="minutes"), "labels": LABEL_NAMES, "tracks": list(index.values())})
        except Exception as e:
            print(f"  skip {t['id']} {t['name']}: {e}", file=sys.stderr)

    save_json(OUT, {"updated": datetime.now(timezone.utc).isoformat(timespec="minutes"), "labels": LABEL_NAMES, "tracks": list(index.values())})
    print(f"catalogue: {len(index)} tracks, {added} newly analysed")
    return 0


if __name__ == "__main__":
    sys.exit(main())
