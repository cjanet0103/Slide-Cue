/**
 * The line under what is being said, as one filled shape (`clip-path: path(…)`): the bottom edge of a box `height` high
 * with round corners, thinning out up the left one, as far as `end`. A border cut off by a clip looks the same, but
 * Safari left a hair line over the box's whole height where it was cut (SEEUN, 2027-01-01).
 */
export function linePath(height: number, radius: number, thick: number, end: number): string {
  if (end <= 0) return "inset(100%)";
  const n = (v: number) => Math.round(v * 100) / 100;
  const start = height - radius;
  const bend = Math.min(end, radius);
  const reach = Math.sqrt(radius ** 2 - (radius - bend) ** 2) / radius; // how far down the corner it has come there
  const under = n(start + radius * reach);
  const over = n(start + (radius - thick) * reach);
  return (
    `path("M0 ${n(start)}A${n(radius)} ${n(radius)} 0 0 0 ${n(bend)} ${under}H${n(end)}V${over}H${n(bend)}` +
    `A${n(radius)} ${n(radius - thick)} 0 0 1 0 ${n(start)}Z")`
  );
}
