import type { Metadata } from "next";
import { Schibsted_Grotesk, DM_Mono } from "next/font/google";
import { Header } from "@/components/Header";
import "./globals.css";

const sans = Schibsted_Grotesk({ variable: "--font-sans", subsets: ["latin"], weight: ["400", "500", "700", "900"] });
const mono = DM_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "ClearCue · The right music for every reel",
  description: "Write what your reel is about. Get cleared music that fits it, cut to your length, ready to download.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`}>
      <body>
        <div className="page">
          <Header />
          {children}
          <footer className="foot">
            <span>ClearCue · By Sooraj Ram</span>
            <span>Music from independent artists on Jamendo, under licences that allow commercial use. Not legal advice.</span>
          </footer>
        </div>
      </body>
    </html>
  );
}
