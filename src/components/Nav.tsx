"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function Nav() {
  const path = usePathname();
  return (
    <nav className="modes">
      <Link href="/" className={path === "/" ? "on" : ""}>
        About
      </Link>
      <Link href="/trending" className={path.startsWith("/trending") ? "on" : ""}>
        Trending
      </Link>
      <Link href="/find" className={path.startsWith("/find") ? "on" : ""}>
        Find music for my reel
      </Link>
    </nav>
  );
}
