/**
 * True when the traveler asked for reduced motion. Environments without matchMedia (unit tests,
 * very old browsers) are treated as reduced so decorative animations stay static there.
 */
export function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}
