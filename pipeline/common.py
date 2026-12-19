"""Shared helpers for ClearCue's offline analysis.

Two kinds of listening, both done here and never on the website:
  * measured features (tempo, key, bass, drums, brightness, loudness) with librosa
  * CLAP sound fingerprints: one vector per track, in the same space as text,
    so "sounds like this song" and "fits this brief" become nearest-neighbour lookups.
Nothing here makes music.
"""
from __future__ import annotations

import base64
import io
import json
import time
import urllib.request
from pathlib import Path

import av
import librosa
import numpy as np
import torch
import torch.nn.functional as F
from transformers import ClapModel, ClapProcessor

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "src" / "data"
MODEL = "laion/larger_clap_general"  # larger_clap_music ships broken text weights
SR = 48000  # CLAP's sample rate
UA = {"User-Agent": "clearcue-pipeline/1.0"}


# ---------- io ----------

def http(url: str, headers: dict | None = None, timeout: int = 40, tries: int = 3) -> bytes:
    for n in range(tries):
        try:
            req = urllib.request.Request(url, headers={**UA, **(headers or {})})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception:
            if n == tries - 1:
                raise
            time.sleep(2 * (n + 1))
    raise RuntimeError("unreachable")


def http_json(url: str) -> dict:
    return json.loads(http(url))


def decode(data: bytes, sr: int = SR, fmt: str | None = None) -> np.ndarray:
    """Any audio bytes (mp3, m4a, even a slice from the middle of an mp3) -> mono float32."""
    out: list[np.ndarray] = []
    with av.open(io.BytesIO(data), format=fmt) as c:
        rs = av.AudioResampler(format="fltp", layout="mono", rate=sr)
        for packet in c.demux(audio=0):
            try:
                frames = packet.decode()
            except av.error.FFmpegError:
                continue  # a cut-off frame at the edge of a slice
            for f in frames:
                for r in rs.resample(f):
                    out.append(r.to_ndarray()[0])
        for r in rs.resample(None):
            out.append(r.to_ndarray()[0])
    return np.concatenate(out).astype(np.float32) if out else np.zeros(0, np.float32)


def pack(v: np.ndarray) -> str:
    """Unit vector -> int8 -> base64 (512 dims = 684 characters)."""
    q = np.clip(np.round(v * 127 / max(1e-6, np.abs(v).max())), -127, 127).astype(np.int8)
    return base64.b64encode(q.tobytes()).decode()


def load_json(path: Path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return default


def save_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")


# ---------- CLAP ----------

class Clap:
    def __init__(self) -> None:
        torch.set_num_threads(max(1, torch.get_num_threads()))
        self.model = ClapModel.from_pretrained(MODEL).eval()
        self.proc = ClapProcessor.from_pretrained(MODEL)

    @staticmethod
    def _vec(out) -> torch.Tensor:
        if isinstance(out, torch.Tensor):
            return out
        for name in ("audio_embeds", "text_embeds", "pooler_output"):
            v = getattr(out, name, None)
            if v is not None:
                return v
        raise TypeError(type(out))

    @torch.no_grad()
    def audio(self, clips: list[np.ndarray]) -> np.ndarray:
        try:
            inp = self.proc(audio=clips, sampling_rate=SR, return_tensors="pt")
        except TypeError:
            inp = self.proc(audios=clips, sampling_rate=SR, return_tensors="pt")
        return F.normalize(self._vec(self.model.get_audio_features(**inp)), dim=-1).numpy()

    @torch.no_grad()
    def text(self, texts: list[str]) -> np.ndarray:
        inp = self.proc(text=texts, return_tensors="pt", padding=True)
        return F.normalize(self._vec(self.model.get_text_features(**inp)), dim=-1).numpy()

    def track(self, y: np.ndarray) -> np.ndarray:
        """One fingerprint for a track: average of up to three 10-second windows."""
        w = SR * 10
        clips = [y[i:i + w] for i in range(0, max(1, len(y) - w + 1), w)][:3] or [y]
        v = self.audio(clips).mean(0)
        return v / (np.linalg.norm(v) + 1e-9)


# ---------- what we heard ----------

KEYS = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"]
MAJ = np.array([6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88])
MIN = np.array([6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17])

# Things a listener would name. Scored by CLAP against the audio, best per group kept.
LABELS = {
    "voice": {
        "rap": "rap vocals, a rapper",
        "male vocals": "a man singing",
        "female vocals": "a woman singing",
        "choir": "a choir singing",
        "instrumental": "instrumental music with no vocals",
    },
    "style": {
        "hip-hop": "hip hop beat",
        "pop": "pop song",
        "Bollywood": "Bollywood film song",
        "Punjabi": "Punjabi bhangra music",
        "Tamil/Telugu film": "South Indian film song",
        "Indian classical": "Indian classical music",
        "EDM": "electronic dance music",
        "lo-fi": "lo-fi chill beat",
        "cinematic": "cinematic orchestral score",
        "acoustic": "acoustic singer-songwriter",
        "rock": "rock band with electric guitars",
        "R&B": "smooth R&B",
        "country": "country music",
        "latin": "reggaeton latin music",
        "holiday": "Christmas holiday music",
        "ambient": "calm ambient music",
        "jazz": "jazz",
        "corporate": "corporate background music",
    },
    "mood": {
        "dark": "dark, moody music",
        "happy": "happy, bright music",
        "romantic": "romantic, tender music",
        "energetic": "energetic, hype music",
        "calm": "calm, relaxing music",
        "sad": "sad, melancholic music",
        "epic": "epic, triumphant music",
        "playful": "playful, quirky music",
        "elegant": "elegant, sophisticated music",
    },
    "lead": {
        "piano": "piano",
        "acoustic guitar": "acoustic guitar",
        "electric guitar": "electric guitar",
        "strings": "orchestral strings",
        "synths": "synthesizers",
        "808 bass": "heavy 808 bass",
        "sitar": "sitar",
        "tabla/dhol": "tabla and dhol drums",
        "flute": "flute",
        "bells": "bells and chimes",
        "brass": "brass section",
    },
}


LABEL_NAMES = {g: list(d) for g, d in LABELS.items()}


class Labeller:
    """Raw CLAP scores for every label. Turning scores into words happens on the site,
    against the whole population (charts + catalogue): a song is called "drum-led" or
    "sitar" only if it stands out from typical music, which removes CLAP's bias toward
    a few labels."""

    def __init__(self, clap: Clap) -> None:
        self.groups = {g: clap.text([f"music with {p}" if g == "lead" else p for p in d.values()]) for g, d in LABELS.items()}

    def __call__(self, emb: np.ndarray) -> dict[str, list[float]]:
        return {g: [round(float(x), 4) for x in T @ emb] for g, T in self.groups.items()}


def unpack(b64: str) -> np.ndarray:
    v = np.frombuffer(base64.b64decode(b64), dtype=np.int8).astype(np.float32)
    return v / (np.linalg.norm(v) + 1e-9)


def measure(y48: np.ndarray) -> dict:
    """Tempo, key, bass, drums, brightness, loudness from up to 30 s of audio."""
    y = librosa.resample(y48[: SR * 30], orig_sr=SR, target_sr=22050)
    sr = 22050
    tempo = float(np.atleast_1d(librosa.beat.beat_track(y=y, sr=sr)[0])[0])
    while tempo and tempo < 66:
        tempo *= 2
    while tempo > 170:
        tempo /= 2
    chroma = librosa.feature.chroma_cqt(y=y, sr=sr).mean(1)
    best = max(
        (float(np.corrcoef(np.roll(prof, k), chroma)[0, 1]), k, mode)
        for k in range(12)
        for prof, mode in ((MAJ, "major"), (MIN, "minor"))
    )
    S = np.abs(librosa.stft(y, n_fft=2048))
    freqs = librosa.fft_frequencies(sr=sr, n_fft=2048)
    power = S**2
    total = power.sum() + 1e-9
    H, P = librosa.decompose.hpss(S)
    perc = float((P**2).sum() / ((H**2).sum() + (P**2).sum() + 1e-9))
    return {
        "bpm": round(tempo),
        "key": f"{KEYS[best[1]]} {best[2]}",
        "mode": best[2],
        "keyConf": round(best[0], 2),
        "bass": round(float(power[freqs < 150].sum() / total), 3),
        "bright": round(float(librosa.feature.spectral_centroid(S=S, sr=sr).mean())),
        "perc": round(perc, 3),
        "loud": round(float(20 * np.log10(librosa.feature.rms(S=S).mean() + 1e-9)), 1),
    }


def heard(y48: np.ndarray, emb: np.ndarray, labeller: Labeller) -> dict:
    return {**measure(y48), "sc": labeller(emb)}


def relabel(item: dict, labeller: Labeller) -> None:
    """Refresh label scores from the stored fingerprint (no audio needed)."""
    h = item.get("heard")
    if h and item.get("emb"):
        for k in ("voice", "style", "mood", "lead"):
            h.pop(k, None)
        h["sc"] = labeller(unpack(item["emb"]))
