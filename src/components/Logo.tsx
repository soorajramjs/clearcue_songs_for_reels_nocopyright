/** Five level-meter bars; the tall blue one doubles as the "cue" marker. */
export function Logo({ size = 30 }: { size?: number }) {
  const w = (size * 34) / 30;
  return (
    <svg className="bars" width={w} height={size} viewBox="0 0 34 30" aria-hidden="true">
      <rect x="0" y="12" width="4" height="18" fill="currentColor" />
      <rect x="7" y="4" width="4" height="26" fill="currentColor" />
      <rect x="14" y="0" width="4" height="30" fill="var(--blue)" />
      <rect x="21" y="8" width="4" height="22" fill="currentColor" />
      <rect x="28" y="15" width="4" height="15" fill="currentColor" />
    </svg>
  );
}
