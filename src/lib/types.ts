export type Market = "in" | "us";

export interface ChartSong {
  rank: number;
  id: string;
  title: string;
  artist: string;
  genre: string;
  lang: string | null;
  image: string;
  url: string;
  preview: string | null;
  /** what the analysis heard in the 30-second preview (absent if not analysed yet) */
  heard?: Heard;
}

/** Measured and listened-for traits of a piece of audio (see pipeline/common.py). */
export interface Heard {
  bpm: number;
  key: string;
  mode: "major" | "minor";
  keyConf: number;
  bass: number;
  bright: number;
  perc: number;
  loud: number;
  /** raw CLAP scores per label group (pipeline) */
  sc?: Record<string, number[]>;
  /** words chosen from sc on the server, only where the song stands out */
  voice: string[];
  mood: string[];
  lead: string[];
}

export type Register = "Luxury" | "Mass" | "Youth" | "Wellness";
export type Occasion = "Everyday" | "Festive" | "Romance" | "Sport";
export type Purpose = "Launch" | "Offer" | "Story" | "Tutorial";

export interface Direction {
  register: Register;
  occasion: Occasion;
  purpose: Purpose;
  /** words from the brief (or the AI's reading) behind each layer */
  why: { register: string[]; occasion: string[]; purpose: string[] };
  tempo: [number, number];
  energy: string;
  lead: string;
  accent: string;
  key: string;
  shape: string;
  /** English search tags for the catalogue */
  tags: string[];
  speed: string[];
  instrumental: boolean;
  source: "rules" | "ai";
}

export interface Like {
  /** chart song id + market, so the server can use its fingerprint */
  id?: string;
  market?: Market;
  title: string;
  artist: string;
  genre: string;
  bpm: number | null;
}

export interface Track {
  id: string;
  name: string;
  artist: string;
  duration: number;
  audio: string;
  download: string | null;
  page: string;
  image: string;
  licenceUrl: string;
  licence: string;
  credit: boolean;
  tags: string[];
  speed: string | null;
  vocal: string | null;
  score: number;
  why: string;
  heard?: Heard;
  /** traits shared with the chart song picked as a reference */
  shares?: string[];
}
