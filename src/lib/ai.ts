import { OCCASIONS, PURPOSES, REGISTERS, compose } from "./direction";
import type { Direction, Occasion, Purpose, Register } from "./types";

/**
 * Optional: let a language model read the brief through the Inference Switchboard.
 * The model never makes music. It only fills in the three layers and some search words,
 * which the catalogue search then uses. If the switchboard is not set up or busy, return null
 * and the rule-based reading is used instead.
 */
export async function readBriefWithAI(brief: string): Promise<Direction | null> {
  const url = process.env.SWITCHBOARD_URL;
  const key = process.env.SWITCHBOARD_KEY;
  if (!url || !key) return null;

  const system = `You help pick background music for a brand's short video ad (Instagram Reels).
Read the brief and answer with JSON only, no prose:
{"register": one of ${JSON.stringify(Object.keys(REGISTERS))},
 "occasion": one of ${JSON.stringify(Object.keys(OCCASIONS))},
 "purpose": one of ${JSON.stringify(Object.keys(PURPOSES))},
 "why": {"register": [short quotes from the brief], "occasion": [...], "purpose": [...]},
 "search_tags": [3 to 6 lowercase English music tags a music library would use: genres, instruments, moods]}
Rules: register sets how much energy (a luxury brand stays restrained even at a festival);
occasion adds cultural colour (Diwali -> sitar, bells); purpose sets the shape (a launch builds to a reveal).
If the brief does not say, use Mass, Everyday and Launch.`;

  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: "json",
        messages: [
          { role: "system", content: system },
          { role: "user", content: brief.slice(0, 1200) },
        ],
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text: string = data.choices?.[0]?.message?.content ?? "";
    const j = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));

    const register = (j.register in REGISTERS ? j.register : "Mass") as Register;
    const occasion = (j.occasion in OCCASIONS ? j.occasion : "Everyday") as Occasion;
    const purpose = (j.purpose in PURPOSES ? j.purpose : "Launch") as Purpose;
    const clean = (a: unknown) => (Array.isArray(a) ? a.filter((x) => typeof x === "string").slice(0, 4) : []);
    const tags = clean(j.search_tags).map((t: string) => t.toLowerCase().replace(/[^a-z ]/g, "").trim()).filter(Boolean);

    return compose(register, occasion, purpose, { register: clean(j.why?.register), occasion: clean(j.why?.occasion), purpose: clean(j.why?.purpose) }, "ai", tags);
  } catch {
    return null;
  }
}
