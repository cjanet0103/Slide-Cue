/*
 * The landing page's last scene (SEEUN, 2027-01-01, over a pile of stars and a turning dial): the days until the talk
 * in very large letters. D-7 rolls by faster and faster, and where the last number would be the logo's star drops in
 * and throws out little ones. A pure drawing of the moment `t` (seconds), so it can be stopped and looked at anywhere.
 */

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const out = (u: number) => 1 - (1 - clamp(u)) ** 3;
const ease = (u: number) => clamp(u) ** 2 * (3 - 2 * clamp(u));
/** Goes a little too far and comes back. */
const back = (u: number) => 1 + 2.2 * (clamp(u) - 1) ** 3 + 1.2 * (clamp(u) - 1) ** 2;
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));

/** When 6, 5, 4, 3, 2 and 1 come up: the days go by faster and faster. */
const ROLLS = [0.6, 1, 1.33, 1.59, 1.79, 1.95];
const ROLL = 0.24;
const FALL = 0.32;
/** The star lands in the number's place. */
export const BANG = 2.5;
/** From here on it stands still. */
export const DONE = 5.2;

/**
 * Measures, in heights of a capital letter. The two gaps are between the inks, so they look the same. Level with the
 * dash the star is hollow and looked too far away (SEEUN, 2027-01-01), so its lower bar reaches in by `TUCK`.
 */
const GAP = 0.19;
const TUCK = 0.13;
const DASH = { width: 0.42, height: 0.165 };
const STAR = 1.16;

/** Little stars thrown out by the landing; made once, always the same. */
const SPARKS = Array.from({ length: 30 }, (_, i) => {
  const r = (n: number) => Math.abs(Math.sin(i * 127.1 + n * 311.7) * 43758.5453) % 1;
  const a = -Math.PI / 2 + ((i / 29) * 2 - 1) * 1.75;
  const v = 2.6 + r(1) * 3;
  return { vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, size: 0.13 + r(2) * 0.25, spin: (r(3) - 0.5) * 14 };
});

type Look = { key: string; ink: string; font: string; shape: Path2D };

/**
 * Where a letter's ink lies at 100px, read from its pixels: what `measureText` says of it didn't fit what Safari drew.
 * Measured again only when the font behind the name has changed (it may still be loading the first time).
 */
type Ink = { left: number; width: number; height: number };
let inks: { of: string; at: Map<string, Ink> } | null = null;
const PAD = 40;
function inksOf(font: string) {
  const g = (inksOf.canvas ??= document.createElement("canvas")).getContext("2d", { willReadFrequently: true })!;
  const [w, h] = [200, 180];
  if (g.canvas.width !== w) [g.canvas.width, g.canvas.height] = [w, h];
  g.font = `800 100px ${font}`;
  const of = `${font} ${g.measureText("D7").width}`;
  if (inks?.of === of) return inks.at;
  const at = new Map<string, Ink>();
  for (const letter of "D1234567") {
    g.clearRect(0, 0, w, h);
    g.fillText(letter, PAD, 140);
    const { data } = g.getImageData(0, 0, w, h);
    let [x0, x1, y0, y1] = [w, 0, h, 0];
    for (let i = 3, n = 0; i < data.length; i += 4, n++) {
      if (data[i] < 128) continue;
      const [px, py] = [n % w, Math.floor(n / w)];
      x0 = Math.min(x0, px);
      x1 = Math.max(x1, px + 1);
      y0 = Math.min(y0, py);
      y1 = Math.max(y1, py + 1);
    }
    at.set(letter, { left: x0 - PAD, width: x1 - x0, height: y1 - y0 });
  }
  inks = { of, at };
  return at;
}
inksOf.canvas = null as HTMLCanvasElement | null;

/** `x`, `y`: the middle of the letters; `cap`: how high they are; `h`: the height of the whole scene. */
export function drawDday(c: CanvasRenderingContext2D, t: number, x: number, y: number, cap: number, h: number, look: Look) {
  const star = (sx: number, sy: number, size: number, turn: number, wide = 1, high = 1) => {
    c.save();
    c.translate(sx, sy);
    c.scale(wide, high);
    c.rotate(turn);
    c.scale(size / 36, size / 36);
    c.fillStyle = look.key;
    c.fill(look.shape);
    c.restore();
  };
  const letters = inksOf(look.font);
  const scale = cap / letters.get("D")!.height;
  const ink = (s: string) => ({ left: letters.get(s)!.left * scale, width: letters.get(s)!.width * scale });

  c.textAlign = "left";
  c.textBaseline = "alphabetic";
  c.font = `800 ${100 * scale}px ${look.font}`;

  // How far the reel has rolled: 0 is the seven, 6 the one.
  const rolled = ROLLS.reduce((sum, at) => sum + back(seg(t, at, at + ROLL)), 0);
  const digits = [7, 6, 5, 4, 3, 2, 1].map((n) => ({ n: String(n), ...ink(String(n)) }));
  const i = clamp(Math.floor(rolled), 0, 5);
  const number = mix(digits[i].width, digits[i + 1].width, clamp(rolled - i));
  const turned = ease(seg(t, BANG - FALL, BANG));
  const slot = mix(number, STAR * cap, turned);
  const tuck = TUCK * cap * turned;

  const D = ink("D");
  const gap = GAP * cap;
  const x0 = x - (D.width + DASH.width * cap + slot + 2 * gap - tuck) / 2;
  const dash = x0 + D.width + gap;
  const place = dash + DASH.width * cap + gap - tuck;
  const since = t - BANG;
  const hit = since > 0 ? Math.exp(-since * 9) * Math.sin(Math.min(since * 20, Math.PI)) : 0;

  // Thrown only as high as the scene has room, so none is cut off at its upper edge.
  const lift = Math.min(1, Math.sqrt(Math.max(0, y / cap - 0.15) / 3.05));
  if (since > 0 && since < DONE - BANG)
    for (const s of SPARKS) {
      const py = y + (s.vy * lift * since + 3.6 * since * since) * cap;
      if (py < h + cap) star(place + slot / 2 + s.vx * since * cap, py, s.size * cap * out(since / 0.2), s.spin * since);
    }

  // The landing makes the letters jump, the nearer one higher.
  c.fillStyle = look.ink;
  c.fillText("D", x0 - D.left, y + cap / 2 - hit * cap * 0.1);
  c.beginPath();
  c.roundRect(dash, y - (DASH.height * cap) / 2 - hit * cap * 0.18, DASH.width * cap, DASH.height * cap, (DASH.height * cap) / 2);
  c.fill();

  // The next day comes from above; the last number is pushed out by the star.
  const pushed = seg(t, BANG - 0.1, BANG + 0.04);
  digits.forEach((d, n) => {
    const off = rolled - n;
    // Gone before it reaches the words below.
    const seen = 1 - (off > 0 ? off * 1.7 : Math.abs(off) ** 1.5) - pushed;
    if (Math.abs(off) >= 1 || seen <= 0) return;
    c.globalAlpha = seen;
    c.fillText(d.n, place + (slot - d.width) / 2 - d.left, y + cap / 2 + (off * 1.05 + pushed * 0.3) * cap);
  });
  c.globalAlpha = 1;

  const fall = seg(t, BANG - FALL, BANG);
  if (fall > 0) {
    const flat = since > 0 ? Math.exp(-since * 11) * Math.cos(since * 24) * 0.24 : -0.12 * fall;
    const from = y + cap;
    star(
      place + slot / 2,
      y - (1 - fall * fall) * from + Math.max(0, flat) * cap * 0.5,
      STAR * cap,
      since > 0 ? (out(since / 1.1) - 1) * Math.PI * 1.5 : -Math.PI * 1.5 - (1 - fall) * 2,
      1 + flat * 0.8,
      1 - flat,
    );
  }
}
