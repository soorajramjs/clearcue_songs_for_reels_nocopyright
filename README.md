<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
    <img src="docs/assets/banner-light.svg" alt="ClearCue: the right music for every reel, in one brief" width="100%">
  </picture>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-002fa7?style=flat-square" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Next.js-16-0a0a0a?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <img src="https://img.shields.io/badge/music-independent%20artists-002fa7?style=flat-square" alt="Music by independent artists">
  <img src="https://img.shields.io/badge/AI%20music-none-0a0a0a?style=flat-square" alt="No AI-generated music">
  <img src="https://img.shields.io/badge/runs%20on-Vercel%20Hobby-0a0a0a?style=flat-square&logo=vercel&logoColor=white" alt="Runs on Vercel Hobby">
</p>

<p align="center">
  <b>Write what your reel is about. Get music that fits it, cut to the second.</b><br>
  Cleared for brand use, matched to the brief, and tunable to what's trending in India and the US.
</p>

<p align="center">
  <a href="#how-it-works">How it works</a> ·
  <a href="#what-you-get">What you get</a> ·
  <a href="#run-it">Run it</a> ·
  <a href="docs/setup.md">Setup guide</a>
</p>

<br>

## What is this

Brands now post reels and ads every week, sometimes every day. Music is the last step, and the most rushed one. Searching a library takes too long, so the team grabs whatever song is trending, which often doesn't suit the brand and can bring a takedown later.

ClearCue turns one line of brief into three tracks that fit it. It reads the brief in three layers, shows you the music direction it picked, searches a catalogue of independent artists' music that allows commercial use, and cuts each track to your reel's length with its lift on your product moment.

## Why it exists

I wanted to see whether the "hassle" part of reel music can be removed entirely: no library browsing, no guessing at moods, no licence anxiety. A first version small enough to ship in days, with one number that says whether it works: **how many people who write a brief download a track.**

## Caveats

- **The catalogue is Jamendo's.** It's broad but light on Indian film-style music, so a "Bollywood" brief gets the closest feel, not a Bollywood song.
- **Jamendo's free API is for non-commercial apps.** If ClearCue ever charges, it needs a commercial deal with Jamendo.
- **Licences are as declared.** ClearCue keeps only CC BY and CC0 tracks and gives you a licence record, but it checks what each track declares; it is not legal advice.
- **The brief reader is rules first.** With the Inference Switchboard connected, a model reads the brief instead; it only fills in the direction, it never makes music.
- **"Sounds like" means the same feel, not the same tune.** It matches tempo, key, groove, bass, lead sound and mood. Copying a melody is exactly what draws a label's notice, so ClearCue never tries.
- **The listening is approximate.** Tempo and key are measured; vocals, instruments and mood come from an AI model (CLAP) that recognises sounds. It's good at "rap over synths", not perfect.

## How it works

```
 OFFLINE (GitHub Actions, no one pushes)
   weekly  Jamendo CC BY / CC0 tracks ─► listen to 3 slices each ─► what we heard + sound fingerprint ─► catalogue.json
   daily   Apple Music charts IN + US ─► listen to each 30s preview ─► what we heard + sound fingerprint ─► charts.json

 ON THE SITE
   brief ─► 3 layers ─► music direction ─► its fingerprint ─┐
                                                            ├─► closest-sounding tracks ─► cut in the browser ─► MP3 / WAV
   optional: a chart song ─► its fingerprint ───────────────┘     lift lands on your product moment
```

A fingerprint is a list of 512 numbers from CLAP, an open AI model trained to put sounds and descriptions in the same space. Two tracks that sound alike get close fingerprints; so do a track and a description of it. Matching is then "which tracks are closest", with tempo and key as tie-breakers. CLAP only listens; it never makes music.

| Layer | Its job | Example: "luxury skincare gift set for Diwali, reveal at the end" |
|---|---|---|
| Brand register | Sets the energy ceiling and sound palette | **Luxury**: restrained, piano and strings |
| Occasion | Adds the cultural colour | **Festive**: sitar or santoor, soft bells, warm major key |
| Purpose | Sets the shape | **Launch**: slow build, lift on the reveal |

When layers pull apart, register decides *how much*, occasion *which colour*, purpose *where the lift goes*. Every layer can be changed with one tap.

## What you get

| | |
|---|---|
| **One-line brief** | Length (15/30/60s), product moment, optional clean loop ending |
| **Visible music direction** | The three layers, the words that triggered them, and the recipe: tempo, energy, lead sound, accent, key, shape |
| **Three tracks, cut to fit** | Each cut chosen so the track's biggest lift lands on your product moment, with real waveforms |
| **Trending charts** | Apple Music's India and US top 50, by language, refreshed daily on its own |
| **Sound like a trend** | Pick a chart song: ClearCue shows what it heard (e.g. *Hip-hop · ~89 BPM · minor key · rap · heavy bass · synths*) and finds cleared tracks with the same feel, each showing what it shares |
| **Trending page** | India and US top 50 with previews, what each song sounds like, climbers and new entries, plain-number insights (typical tempo, minor-key share, the standout sound, languages) and a shortlist of songs that are easy to cut a reel to |
| **Matched by sound** | Briefs and chart songs are matched to how tracks actually sound, not just their tags |
| **Downloads** | MP3 cut, WAV cut, full track, licence record, credit line for the caption |
| **No AI music** | Every track is by an independent artist |
| **Optional AI reading** | Plug in the Inference Switchboard and a free model reads the brief |

## Run it

```bash
cp .env.example .env.local   # add your free JAMENDO_CLIENT_ID
npm install
npm run dev
```

Keys, the Switchboard hook-up and deploying to Vercel are in the [setup guide](docs/setup.md).

## Files that matter

| File | What it holds |
|---|---|
| [`src/lib/direction.ts`](src/lib/direction.ts) | Reads a brief into the three layers and builds the recipe |
| [`src/lib/ai.ts`](src/lib/ai.ts) | Optional brief reading through the Inference Switchboard |
| [`src/lib/jamendo.ts`](src/lib/jamendo.ts) | Catalogue search, licence filter and ranking |
| [`src/lib/audio.ts`](src/lib/audio.ts) | In-browser cut, waveform, tempo estimate, MP3 and WAV export |
| [`src/lib/sound.ts`](src/lib/sound.ts) | Matching by sound fingerprints, at request time |
| [`src/lib/layers.json`](src/lib/layers.json) | Trigger words, recipes and sound descriptions for the three layers (shared with the pipeline) |
| [`pipeline/`](pipeline) | The listening jobs: charts (daily), catalogue and brief fingerprints (weekly) |
| [`src/lib/insights.ts`](src/lib/insights.ts) | The Trending page's insights: templates over counts, no AI |
| [`src/lib/charts.ts`](src/lib/charts.ts) | The chart strip: analysed charts first, live Apple feed as fallback |
| [`src/app/find/`](src/app/find) | The brief → tracks flow |

## License

MIT for the code. Each track keeps its own Creative Commons licence, shown on the track and in its licence record.
