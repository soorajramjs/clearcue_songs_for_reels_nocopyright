import Link from "next/link";

export default function About() {
  return (
    <main>
      <section className="ab-hero">
        <div className="kick">About ClearCue</div>
        <h1>
          The right music for every reel.
          <br />
          <span>In one brief.</span>
        </h1>
        <p className="lede">
          Brands now post reels and ads every week, sometimes every day. Music is the last step, and the most rushed one.
          Write what your reel is about and ClearCue hands you tracks that fit it, cut to your length, ready to download.
        </p>
        <div className="ab-by">By Sooraj Ram</div>
        <div className="ab-acts">
          <Link href="/find" className="btn acc big">
            Find music for my reel
          </Link>
        </div>
      </section>

      <section className="ab-grid">
        <div className="ab-col">
          <div className="ab-n">01</div>
          <h3>The problem</h3>
          <p>
            The number of reels has gone up; the time to pick music hasn&apos;t. Searching a music library takes too long,
            so teams grab whatever song is trending.
          </p>
          <p>
            That song often doesn&apos;t suit the brand, and the brand never needed it. Hit songs rarely beat well-chosen
            library music in ads.
          </p>
        </div>
        <div className="ab-col">
          <div className="ab-n">02</div>
          <h3>What good ad music does</h3>
          <p>
            Music that fits the product changes what people choose. Shops playing French music sell more French wine; play
            German music and German wine sells more. Music that fits also makes an ad easier to remember and to like.
          </p>
          <p>It has to fit the reel too: the right length, a peak on the product moment, a feel that suits the occasion.</p>
        </div>
        <div className="ab-col">
          <div className="ab-n">03</div>
          <h3>How ClearCue works</h3>
          <p>
            <b>Write your brief.</b> One line on what the reel is about. ClearCue reads the brand&apos;s register, the
            occasion and the purpose, and shows you the music direction it picked. Change any part with one tap.
          </p>
          <p>
            <b>Get your tracks.</b> Three options, cut to your length. Want it to feel like something trending? Pick a
            chart song and the results re-tune to it.
          </p>
        </div>
      </section>

      <section className="ab-strip">
        <div>
          <b>Made by musicians</b>
          <span>No AI-generated music. Every track is by an independent artist.</span>
        </div>
        <div>
          <b>Cut to the second</b>
          <span>15, 30 or 60 seconds, with the track&apos;s lift landing where your product shows up.</span>
        </div>
        <div>
          <b>Trend-aware</b>
          <span>This week&apos;s charts for India and the US, across languages, as a reference for the feel.</span>
        </div>
        <div>
          <b>No legal surprises</b>
          <span>Every track carries a licence that allows commercial use, so no label notice later.</span>
        </div>
      </section>

      <section className="reels">
        <div>
          <div className="kick">Made for Reels</div>
          <h2>What the Reels feed rewards, and how the music helps</h2>
        </div>
        <ol>
          <li>
            <div>
              <b>Watch time comes first.</b>
              <span>Instagram ranks reels by how long people watch, then by shares and likes. A track that builds to your
              product moment keeps people watching to the end.</span>
            </div>
          </li>
          <li>
            <div>
              <b>Most reels are watched with sound on.</b>
              <span>Silent or muted reels lose out. Music isn&apos;t decoration here; it&apos;s half the reel.</span>
            </div>
          </li>
          <li>
            <div>
              <b>Hook early, loop clean.</b>
              <span>The first two seconds decide the scroll. A clean ending makes a replay feel natural, and replays add
              watch time.</span>
            </div>
          </li>
          <li>
            <div>
              <b>Muted audio is a reach killer.</b>
              <span>An unlicensed song can be muted or taken down after you post, and the reach goes with it. Cleared music
              stays up.</span>
            </div>
          </li>
        </ol>
      </section>
    </main>
  );
}
