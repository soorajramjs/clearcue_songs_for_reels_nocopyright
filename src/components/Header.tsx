import Link from "next/link";
import { Logo } from "./Logo";
import { Nav } from "./Nav";

export function Header() {
  return (
    <header className="hdr">
      <Link href="/" className="logo" aria-label="ClearCue home">
        <Logo />
        <span className="wm">
          Clear<i>Cue</i>
        </span>
      </Link>
      <span className="by">By Sooraj Ram</span>
      <Nav />
    </header>
  );
}
