export interface Point {
  x: number;
  y: number;
}

/** A curve through evenly spaced points that bends nowhere sharply (natural cubic spline), as an SVG path. */
export function smoothPath(points: Point[]): string {
  const last = points.length - 1;
  if (last < 1) return "";
  const step = points[1].x - points[0].x;
  // How much the curve bends at each point (its second derivative times step²/6); none at the two ends.
  const bend: number[] = points.map(() => 0);
  const c: number[] = [0];
  for (let i = 1; i < last; i++) {
    const d = points[i + 1].y - 2 * points[i].y + points[i - 1].y;
    c[i] = 1 / (4 - c[i - 1]);
    bend[i] = (d - bend[i - 1]) * c[i];
  }
  for (let i = last - 1; i > 0; i--) bend[i] -= c[i] * bend[i + 1];

  const n = (v: number) => +v.toFixed(2);
  return points.slice(1).reduce((path, to, i) => {
    const from = points[i];
    const rise = to.y - from.y;
    const y1 = from.y + (rise - 2 * bend[i] - bend[i + 1]) / 3;
    const y2 = to.y - (rise + bend[i] + 2 * bend[i + 1]) / 3;
    return `${path} C${n(from.x + step / 3)} ${n(y1)} ${n(to.x - step / 3)} ${n(y2)} ${n(to.x)} ${n(to.y)}`;
  }, `M${n(points[0].x)} ${n(points[0].y)}`);
}
