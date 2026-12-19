"""Turn every music direction (4 registers x 4 occasions x 4 purposes) into a CLAP
text fingerprint, so a brief can be matched against how tracks actually sound,
not only against their tags. Re-run whenever src/lib/layers.json changes.

    python pipeline/directions.py
"""
from __future__ import annotations

import json
import sys

from common import DATA, ROOT, Clap, pack, save_json

LAYERS = json.loads((ROOT / "src" / "lib" / "layers.json").read_text(encoding="utf-8"))


def prompts(r: dict, o: dict, p: dict) -> list[str]:
    parts = [r["sound"], o["sound"], p["sound"]]
    core = ", ".join(x for x in parts if x)
    # A few phrasings per direction, averaged, steady the text side of CLAP.
    return [
        f"{core}",
        f"background music for a brand ad: {core}",
        f"{r['sound']}; {o['sound'] or 'everyday feel'}; {p['sound']}",
    ]


def main() -> int:
    clap = Clap()
    out = {}
    for rn, r in LAYERS["registers"].items():
        for on, o in LAYERS["occasions"].items():
            for pn, p in LAYERS["purposes"].items():
                v = clap.text(prompts(r, o, p)).mean(0)
                out[f"{rn}|{on}|{pn}"] = pack(v / (sum(v * v) ** 0.5))
    save_json(DATA / "directions.json", out)
    print(f"directions: {len(out)} fingerprints")
    return 0


if __name__ == "__main__":
    sys.exit(main())
