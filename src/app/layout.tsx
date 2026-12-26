import type { Metadata } from "next";
import { Schibsted_Grotesk, DM_Mono } from "next/font/google";
import { Header } from "@/components/Header";
import "./globals.css";

const sans = Schibsted_Grotesk({ variable: "--font-sans", subsets: ["latin"], weight: ["400", "500", "700", "900"] });
const mono = DM_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "ClearCue · The right music for every reel · by Sooraj Ram",
  authors: [{ name: "Sooraj Ram", url: "https://github.com/soorajramjs" }],
  description: "Write what your reel is about. Get cleared music that fits it, cut to your length, ready to download. By Sooraj Ram.",
};

// Tells search engines who made this and which profiles are the same person.
const MADE_BY = {"@context": "https://schema.org", "@type": "WebApplication", "name": "ClearCue", "author": {"@type": "Person", "name": "Sooraj Ram", "url": "https://github.com/soorajramjs", "sameAs": ["https://github.com/soorajramjs", "https://www.linkedin.com/in/sooraj-ram-4a206a162", "https://medium.com/@nytt_liv"]}};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(MADE_BY) }} />
        <div className="page">
          <Header />
          {children}
          <footer className="foot">
            <span>ClearCue · By <a href="https://github.com/soorajramjs" target="_blank" rel="me noopener">Sooraj Ram</a> · <a href="https://www.linkedin.com/in/sooraj-ram-4a206a162" target="_blank" rel="me noopener">LinkedIn</a> · <a href="https://medium.com/@nytt_liv" target="_blank" rel="me noopener">Medium</a></span>
            <span>Music from independent artists on Jamendo, under licences that allow commercial use. Not legal advice.</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
