# Setup

About 15 minutes. You need Node 22+.

## 1. Jamendo key (required)

1. Sign in at https://devportal.jamendo.com and create an application.
2. Copy its **Client ID**.
3. `cp .env.example .env.local` and paste it as `JAMENDO_CLIENT_ID`.

Without it the site still runs: you see the music direction and the charts, and a notice where the tracks would be.

Use **devportal.jamendo.com** for the key. *Jamendo Music* is the free listening site (its account is what you sign in with); *Jamendo Licensing* is their paid shop for commercial licences, which ClearCue doesn't need for CC BY / CC0 tracks.

## 2. Inference Switchboard (optional)

ClearCue reads briefs with built-in rules. To let a free model read them instead:

1. In your Inference Switchboard folder, create an app key: `npm run new-app-key -- clearcue 300`, then `npm run sync-keys` and redeploy the switchboard.
2. Add to ClearCue's `.env.local` (and to Vercel):
   - `SWITCHBOARD_URL`: the switchboard's OpenAI-style base URL (the same one other apps use)
   - `SWITCHBOARD_KEY`: the key you just created
3. Briefs then show **"read with AI"** next to Step 2. If the switchboard is busy or unreachable, ClearCue falls back to its rules silently.

The model is only asked to fill the three layers (register, occasion, purpose) and a few search tags, on the `json` lane. It never makes music.

## 3. Run locally

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # must pass before pushing
```

## 4. Deploy

1. Push the repo with GitHub Desktop (it respects `.gitignore`; `.env.local` stays on your machine).
2. Import it in Vercel and add `JAMENDO_CLIENT_ID` (plus the two Switchboard values if you use them) under Settings → Environment Variables.
3. Deploy.

## The listening index (pipeline/)

ClearCue matches by sound, so tracks and chart songs are listened to ahead of time, never on the website.

| Job | When | What it writes |
|---|---|---|
| `pipeline/charts.py` | daily, `.github/workflows/charts.yml` | `src/data/charts.json`: top 50 India + US, what we heard, fingerprints; `src/data/history.json`: 28 days of ranks for climbers and new entries |
| `pipeline/catalogue.py` | weekly, `.github/workflows/catalogue.yml` | `src/data/catalogue.json`: up to 3,000 CC BY / CC0 Jamendo tracks |
| `pipeline/directions.py` | weekly, same job | `src/data/directions.json`: one fingerprint per music direction (64) |

Each job commits its file; Vercel redeploys on the commit. Nobody pushes anything. The commits are authored as the repo owner so Vercel Hobby accepts them.

**One-time setup after the first push:**
1. GitHub repo → Settings → Secrets and variables → Actions → New secret: `JAMENDO_CLIENT_ID`.
2. Actions tab → **Catalogue (weekly)** → Run workflow. The first run listens to about 800 tracks (about 1–2 hours on GitHub's free runners); each weekly run adds more until 3,000.
3. Actions tab → **Charts (daily)** → Run workflow, once, to check it.

GitHub Actions is free for public repos; a private repo uses about 400 of its 2,000 free minutes a month.

**Run locally instead** (Python 3.11+):

```bash
python -m venv pipeline/.venv
pipeline/.venv/Scripts/pip install -r pipeline/requirements.txt   # macOS/Linux: pipeline/.venv/bin/pip
pipeline/.venv/Scripts/python pipeline/charts.py
pipeline/.venv/Scripts/python pipeline/directions.py
JAMENDO_CLIENT_ID=... NEW_PER_RUN=300 pipeline/.venv/Scripts/python pipeline/catalogue.py
```

The first run downloads the CLAP model once (about 0.8 GB). Keep `transformers` below 5: version 5 loads CLAP with random text weights, silently.

Until `catalogue.json` has tracks, the site falls back to a live tag search on Jamendo. If the daily chart job ever fails, the strip falls back to Apple's live feed (without "what we heard").

## Tuning the brief reader

All trigger words and recipes:

- `REGISTERS`: words that signal luxury, mass, youth or wellness, with tempo range, energy, lead sound and search tags
- `OCCASIONS`: festivals and moments, with the accent instruments
- `PURPOSES`: launch, offer, story, tutorial, with the track shape

They live in `src/lib/layers.json`, shared with the pipeline. Add a word, save, and the next brief picks it up. If you change a `sound` description, re-run `pipeline/directions.py`.
