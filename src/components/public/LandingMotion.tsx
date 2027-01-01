"use client";

import { useEffect, useRef } from "react";
import { SYMBOL_PATH } from "@/components/brand/Logo";
import { HEARD_BARS, REST_BARS } from "@/components/brand/starBars";
import { linePath } from "@/lib/linePath";
import paceStyles from "@/components/editor/PaceBadge.module.css";
import styles from "./Landing.module.css";

/*
 * Moves the landing page's star. The page itself is plain server HTML; this finds its parts by data-l and draws on two
 * canvases, so nothing here is needed to read the page. With reduced motion it draws one still picture.
 */

const TAU = Math.PI * 2;
/** The logo star's own units: longest bar ends at 18; half its thickness as a solid. */
const RADIUS = 18;
const HALF = 0.955;

const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const ease = (u: number) => u * u * (3 - 2 * u);
/** Falls faster and faster, then bounces twice. */
const fall = (u: number) => {
  if (u < 0.6) return (u / 0.6) ** 2;
  if (u < 0.85) {
    const v = (u - 0.6) / 0.25;
    return 1 - 0.8 * v * (1 - v);
  }
  const v = (u - 0.85) / 0.15;
  return 1 - 0.2 * v * (1 - v);
};

type Spot = { x: number; y: number; s: number };
type Pose = Spot & { rx: number; ry: number; rz: number };
type Ball = { x: number; y: number; vx: number; vy: number; r: number; a: number; w: number };

export function LandingMotion() {
  const skyRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const sky = skyRef.current;
    const g = sky?.getContext("2d");
    const root = sky?.closest("main");
    if (!sky || !g || !root) return;
    const part = (name: string) => root.querySelector<HTMLElement>(`[data-l="${name}"]`)!;
    const end = part("end");
    const pile = part("pile") as HTMLCanvasElement;
    const pg = pile.getContext("2d")!;
    const stage = part("stage");
    const spot = part("spot");
    const rows = [...root.querySelectorAll<HTMLElement>("[data-row]")];
    const slots = rows.map((r) => r.querySelector<HTMLElement>("[data-slot]")!);

    const css = getComputedStyle(document.documentElement);
    const FACE = css.getPropertyValue("--key").trim() || "#00ebf8";
    const SIDE = "#00b4c4";
    const shape = new Path2D(SYMBOL_PATH);
    // Browsers without `scripting` in CSS don't pin the scenes, so nothing can play while scrolling.
    const calm =
      window.matchMedia("(prefers-reduced-motion: reduce)").matches || !window.matchMedia("(scripting: enabled)").matches;

    const off = new AbortController();
    const on = { signal: off.signal, passive: true };

    /** A thin solid star: the same shape drawn from back to front, a flat face on top. */
    const star = (c: CanvasRenderingContext2D, p: Pose) => {
      const s = p.s / 2 / RADIUS;
      const [cx, sx, cy, sy, cz, sz] = [p.rx, p.ry, p.rz].flatMap((a) => [Math.cos(a), Math.sin(a)]);
      const depth = HALF * s * (cx * cy >= 0 ? 1 : -1);
      const n = Math.max(1, Math.ceil((2 * HALF * s * Math.hypot(sy, sx * cy)) / 0.7));
      for (let i = 0; i <= n; i++) {
        const z = ((i / n) * 2 - 1) * depth;
        c.save();
        c.translate(p.x + sy * z, p.y - sx * cy * z);
        c.transform(cy * cz * s, (cx * sz + sx * sy * cz) * s, -cy * sz * s, (cx * cz - sx * sy * sz) * s, 0, 0);
        c.fillStyle = i === n ? FACE : SIDE;
        c.fill(shape);
        c.restore();
      }
    };

    /** Follows a script: give it how much is said (0 to 1), get the place of the star. */
    const follow = (el: HTMLElement) => {
      // The last slide is only there to come: it is never said.
      const lines = [...el.querySelectorAll("p")].filter((p) => !p.closest('[data-part="next"]'));
      const backs = lines.map((p) => p.querySelector("i")!);
      let sum = 0;
      const words = lines.flatMap((p, line) =>
        [...p.querySelectorAll<HTMLElement>("[data-word]")].map((w) => {
          const from = sum;
          sum += (w.textContent?.length ?? 0) + 1;
          return { w, line, from, to: sum };
        }),
      );
      const drawn = backs.map(() => "");
      const slides = [...el.querySelectorAll<HTMLElement>("[data-part]")];
      return (said: number): Spot & { word: number; slide: number; since: number } => {
        const at = said * sum;
        let k = words.findIndex((i) => at < i.to);
        if (k < 0) k = words.length - 1;
        const now = words[k];
        const f = clamp((at - now.from) / (now.to - now.from));
        const fs = parseFloat(getComputedStyle(el).fontSize);
        lines.forEach((p, i) => {
          p.className = i === now.line ? styles.now : i < now.line ? styles.past : "";
        });
        const slide = slides.findIndex((d) => d.contains(now.w));
        slides.forEach((d, i) => d.classList.toggle(styles.current, i === slide));
        words.forEach((i, j) => i.w.classList.toggle(styles.said, i.line === now.line && j < k));

        // How much the laptop is magnified: places inside it are measured without that.
        const zoom = el.getBoundingClientRect().width / el.offsetWidth || 1;
        // The screen lines the sentence takes.
        const P = lines[now.line].getBoundingClientRect();
        const parts: { t: number; b: number; l: number; r: number; to: number }[] = [];
        words.forEach((i, j) => {
          if (i.line !== now.line) return;
          const q = i.w.getBoundingClientRect();
          const r = {
            top: (q.top - P.top) / zoom,
            bottom: (q.bottom - P.top) / zoom,
            left: (q.left - P.left) / zoom,
            right: (q.right - P.left) / zoom,
          };
          const last = parts.at(-1);
          if (last && Math.abs(last.t - r.top) < 4) {
            last.r = r.right;
            last.to = j;
          } else parts.push({ t: r.top, b: r.bottom, l: r.left, r: r.right, to: j });
        });
        const me = now.w.getBoundingClientRect();
        const line = 0.25 * fs;
        // The box is as high as the script's line step, as in the app.
        const half = parseFloat(getComputedStyle(el).lineHeight) / 2;
        const size = fs;
        const mid = half - line / 2;
        const x = me.left + me.width * f;

        // The app's look: a grey box whose bottom edge fills with the key colour.
        // One box however many screen lines the sentence takes; only the line being read is marked.
        const here = parts[Math.max(0, parts.findIndex((r) => k <= r.to))];
        const last = parts[parts.length - 1];
        const cyOf = (r: { t: number; b: number }) => (r.t + r.b) / 2;
        const left = Math.min(...parts.map((r) => r.l)) - 0.6 * fs;
        const right = Math.max(...parts.map((r) => r.r)) + 0.6 * fs;
        const top = cyOf(parts[0]) - half;
        const height = cyOf(last) + mid + line / 2 - top;
        const place = (h: number) => `left:${left}px;top:${top}px;width:${right - left}px;height:${h}px;border-radius:0.5em`;
        const until = said <= 0 ? left : (x - P.left) / zoom;
        const box = place(height);
        const lineBox = cyOf(here) + mid + line / 2 - top;
        const fill = `<i class="${styles.line}" style='${place(lineBox)};clip-path:${linePath(lineBox, 0.5 * fs, line, until - left)}'></i>`;
        const drawing = `<i class="${styles.box}" style="${box}"></i>${fill}`;
        backs.forEach((b, i) => {
          const html = i === now.line ? drawing : "";
          if (drawn[i] !== html) b.innerHTML = drawn[i] = html;
        });
        const since = (words.find((i) => slides[slide]?.contains(i.w))?.from ?? 0) / sum;
        return { x: x + size * 0.62 * zoom, y: (me.top + me.bottom) / 2 + mid * zoom, s: size * zoom, word: k, slide, since };
      };
    };

    const total = part("total");
    const slide = part("slide");
    const clock = (el: HTMLElement, sec: number) => {
      const t = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
      if (el.textContent !== t) el.textContent = t;
    };
    const follow1 = follow(part("script"));
    const follow2 = follow(part("script2"));
    // As beside the app's 일시정지: the star moves with every word, and the word tells the pace.
    const pace = part("pace");
    const paceWord = pace.querySelector("span")!;
    const bars = [...pace.querySelectorAll("line")];
    const shapeBars = (lengths: number[]) =>
      bars.forEach((b, i) => {
        b.style.strokeDasharray = `${lengths[i]} 300`;
      });
    let heard = -1;
    let quiet = 0;
    const tell = (word: number, slideNo: number) => {
      if (word === heard) return;
      if (heard >= 0) {
        shapeBars(HEARD_BARS[word % HEARD_BARS.length]);
        window.clearTimeout(quiet);
        quiet = window.setTimeout(() => shapeBars(REST_BARS), 700);
      }
      heard = word;
      // The second slide is said too fast, so that the page shows what happens then.
      const look = slideNo === 1 ? "fast" : "good";
      pace.className = `${paceStyles.badge} ${paceStyles[look]}`;
      paceWord.textContent = word < 3 ? "듣고\u00a0있어요" : look === "fast" ? "빨라요" : "적당해요";
    };
    const laptop = part("laptop");
    const readTitle = part("readTitle");
    /** Where the laptop goes when the page moves up to its screen, so that the script can be read. */
    let close = { x: 0, y: 0, k: 1};
    const approach = (u: number) => {
      const e = close.k > 1 ? ease(u) : 0;
      // Evenly in the eye: growing by the same share each step.
      const k = close.k ** e;
      const f = e && (k - 1) / (close.k - 1);
      laptop.style.transform = e ? `translateX(-50%) translate(${close.x * f}px, ${close.y * f}px) scale(${k})` : "";
      readTitle.style.opacity = e ? String(clamp(1 - u * 2.5)) : "";
    };
    const shown = part("shown");
    const count = part("count");
    // Four sentences take about 22 seconds, so the clocks run with the words.
    const read1 = (said: number) => {
      const at = follow1(said);
      clock(total, Math.floor(said * 22));
      clock(slide, Math.floor((said - at.since) * 22));
      tell(at.word, at.slide);
      if (shown.dataset.slide !== String(at.slide)) {
        shown.dataset.slide = String(at.slide);
        count.textContent = String(at.slide + 1);
      }
      return at;
    };

    let W = 0;
    let H = 0;
    let D = 1;
    let scenes = { a: { t: 0, L: 0 }, b: { t: 0, L: 0 }, c: { t: 0, L: 0 } };
    const measure = () => {
      D = Math.min(2, window.devicePixelRatio || 1);
      // Without the scrollbar, which takes room on Windows: the canvas would be squeezed and the star touch its line.
      W = document.documentElement.clientWidth;
      H = window.innerHeight;
      sky.width = W * D;
      sky.height = H * D;
      const box = (name: string) => {
        const r = part(name).getBoundingClientRect();
        return { t: r.top + window.scrollY, L: r.height - H };
      };
      scenes = { a: box("read"), b: box("result"), c: box("stage") };
      approach(0);
      close = { x: 0, y: 0, k: 1 };
      const glass = laptop.firstElementChild as HTMLElement;
      const desk = glass.firstElementChild as HTMLElement;
      desk.style.setProperty("--shrink", String(glass.clientWidth / desk.offsetWidth));
      if (calm || W <= 600) return;
      const whole = laptop.getBoundingClientRect();
      const screen = glass.getBoundingClientRect();
      const pinTop = laptop.closest(`.${styles.stick}`)!.getBoundingClientRect().top;
      const gap = 24;
      // About two thirds of the window's width, more on a small one (SEEUN: it needn't fill the window).
      const width = Math.min(W - 2 * gap, Math.max(W * 0.68, 960));
      const k = Math.max(1, Math.min(width / screen.width, (H * 0.82) / screen.height));
      const top = (H - screen.height * k) / 2;
      const middle = { x: whole.left + whole.width / 2, y: whole.top + whole.height / 2 };
      close = {
        x: W / 2 - (middle.x + (screen.left + screen.width / 2 - middle.x) * k),
        y: top + pinTop - (middle.y + (screen.top - middle.y) * k),
        k,
      };
    };
    const center = (el: HTMLElement): Spot => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width };
    };
    const heroSize = () => (W > 820 ? Math.min(W * 0.25, H * 0.5, 400) : Math.min(W * 0.46, H * 0.26));

    const drop = (A: Spot, B: Spot, u: number, swell: number): Pose => {
      const turn = TAU * 2;
      return {
        x: mix(A.x, B.x, ease(clamp(u / 0.75))),
        y: mix(A.y, B.y, fall(u)),
        s: mix(A.s, B.s, ease(clamp(u / 0.75))) + Math.sin(Math.PI * clamp(u / 0.8)) * swell,
        rx: turn * ease(clamp(u / 0.85)),
        ry: (turn / 2) * Math.sin(Math.PI * clamp(u / 0.85)),
        rz: turn * ease(u),
      };
    };

    /* ---- the falling star ---- */
    let s = window.scrollY;
    let drawnAt = -1;
    let time = 0;
    let mx = 0;
    let my = 0;
    let dirty: [number, number, number, number] | null = null;
    const STEP = [0, 0.36, 0.7];
    const frame = () => {
      const { a, b, c } = scenes;
      const seg = (p: number, q: number) => clamp((s - p) / (q - p));
      const a1 = a.t + a.L * 0.03;
      // Once the star has landed the page moves up to the screen, and back again when all is said.
      const a0 = a.t + a.L * 0.15;
      const a2 = a.t + a.L * 0.87;
      const b1 = b.t + b.L * 0.06;
      const b2 = b.t + b.L * 0.9;
      const c1 = c.t + c.L * 0.1;
      const c2 = c.t + c.L * 0.72;
      const c3 = c.t + c.L;
      // Only the hanging star moves by itself; everything else changes with the scroll.
      if (s === drawnAt && s >= a1) return;
      drawnAt = s;
      const near = (q: { t: number; L: number }) => s > q.t - H * 1.2 && s < q.t + q.L + H * 1.2;
      const said1 = seg(a0, a2);
      if (near(a)) approach(s < a2 ? seg(a1, a0) : 1 - seg(a2, a.t + a.L));
      const said2 = seg(c1, c2);
      const h1 = near(a) ? read1(said1) : { x: 0, y: -999, s: 30 };
      const h2 = near(c) ? follow2(said2) : { x: 0, y: -999, s: 20 };
      stage.classList.toggle(styles.turned, said2 >= 1);
      const u2 = seg(b1, b2);
      rows.forEach((r, i) => r.classList.toggle(styles.waiting, !(s >= b1 - (b1 - a2) * 0.38 && u2 >= STEP[i])));
      // While the star still stands beside it, the first finding goes into the script.
      rows[0].classList.toggle(styles.fixed, u2 >= 0.1);

      let o: Pose;
      if (s < a1) {
        const u = clamp((seg(0, a1) - 0.06) / 0.94);
        const k = 1 - ease(clamp(u * 4));
        o = drop({ ...center(spot), s: heroSize() }, h1, u, 0);
        o.rx += k * (0.34 + Math.sin(time * 0.9) * 0.1 - my * 0.25);
        o.ry += k * (-0.42 + Math.sin(time * 0.7) * 0.14 + mx * 0.45);
        o.rz += k * (-0.12 + Math.sin(time * 0.5) * 0.05);
        o.y += k * Math.sin(time * 1.1) * 8;
      } else if (s < a2) o = { ...h1, rx: 0, ry: 0, rz: said1 * TAU * 5 };
      else if (s < b1) o = drop(h1, center(slots[0]), seg(a2, b1), W * 0.13);
      else if (s < b2) {
        let i = 0;
        while (i < 2 && u2 >= STEP[i + 1]) i++;
        const A = center(slots[i]);
        o = { ...A, rx: 0, ry: 0, rz: 0 };
        const next = STEP[i + 1];
        if (i < 2 && u2 > next - 0.16) {
          const u = (u2 - next + 0.16) / 0.16;
          const B = center(slots[i + 1]);
          o = { x: A.x, y: mix(A.y, B.y, u * u) - Math.sin(Math.PI * u) * H * 0.07, s: A.s, rx: TAU * u, ry: 0, rz: 0 };
        }
      } else if (s < c1) o = drop(center(slots[2]), h2, seg(b2, c1), W * 0.2);
      else if (s < c2) o = { ...h2, rx: 0, ry: 0, rz: said2 * TAU * 3 };
      else {
        const u = seg(c2 + (c3 - c2) * 0.35, c3 + H * 0.35);
        const y = near(c) && u < 1 ? h2.y + u * u * H * 1.3 : -9999;
        o = { x: h2.x, y, s: mix(h2.s, W * 0.26, ease(u)), rx: u * 7, ry: u * 3, rz: u * 4 };
      }

      g.setTransform(D, 0, 0, D, 0, 0);
      if (dirty) g.clearRect(...dirty);
      dirty = null;
      if (o.y > -o.s && o.y < H + o.s) {
        const m = o.s * 0.75 + 4;
        star(g, o);
        dirty = [o.x - m, o.y - m, m * 2, m * 2];
      }
    };

    /* ---- the pile ---- */
    let pw = 0;
    let ph = 0;
    let balls: Ball[] = [];
    let alive = false;
    let rest = 0;
    let pointer: { x: number; y: number } | null = null;
    const setup = () => {
      const r = pile.getBoundingClientRect();
      pw = r.width;
      ph = r.height;
      pile.width = pw * D;
      pile.height = ph * D;
      const k = clamp(pw / 1440, 0.5, 1.1);
      const sizes = [112, 92, 74, 58, 44, 32];
      balls = [];
      let area = pw * ph * 0.25;
      for (let i = 0; area > 0 && i < 90; i++) {
        const q = (sizes[(i * 7 + 3) % 6] * k * (0.9 + ((i * 37) % 20) / 100)) / 2;
        balls.push({
          x: pw * (0.06 + 0.88 * ((i * 0.618) % 1)),
          y: -q - i * ph * 0.055,
          vx: (((i * 53) % 9) - 4) * 0.4,
          vy: 0,
          r: q,
          a: i * 1.3,
          w: (((i * 31) % 7) - 3) * 0.02,
        });
        area -= q * q * 4;
      }
    };
    const collide = (p: Ball, q: Ball) => {
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const m = (p.r + q.r) * 0.95;
      if (Math.abs(dx) > m || Math.abs(dy) > m) return;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d >= m) return;
      const nx = dx / d;
      const ny = dy / d;
      const mp = p.r * p.r;
      const mq = q.r * q.r;
      const ip = mq / (mp + mq);
      const iq = mp / (mp + mq);
      const push = (m - d) * 0.8;
      p.x -= nx * push * ip;
      p.y -= ny * push * ip;
      q.x += nx * push * iq;
      q.y += ny * push * iq;
      const v = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
      if (v < 0) {
        const J = -v * 1.15;
        p.vx -= nx * J * ip;
        p.vy -= ny * J * ip;
        q.vx += nx * J * iq;
        q.vy += ny * J * iq;
      }
      const slip = ((q.vx - p.vx) * -ny + (q.vy - p.vy) * nx) * 0.04;
      p.vx += -ny * slip * ip;
      p.vy += nx * slip * ip;
      q.vx -= -ny * slip * iq;
      q.vy -= nx * slip * iq;
      p.w += (slip / p.r) * 0.5;
      q.w += (slip / q.r) * 0.5;
    };
    const physics = () => {
      for (const b of balls) {
        b.vy += 0.62;
        b.vx *= 0.995;
        b.x += b.vx;
        b.y += b.vy;
        b.a += b.w;
        b.w *= 0.985;
        if (!pointer) continue;
        const dx = b.x - pointer.x;
        const dy = b.y - pointer.y;
        const d = Math.hypot(dx, dy);
        const m = b.r + 60;
        if (d < m && d > 0) {
          b.vx += (dx / d) * (m - d) * 0.05;
          b.vy += (dy / d) * (m - d) * 0.05;
        }
      }
      for (let n = 0; n < 8; n++)
        balls.forEach((p, i) => {
          for (let j = i + 1; j < balls.length; j++) collide(p, balls[j]);
          if (p.x < p.r) {
            p.x = p.r;
            p.vx = Math.abs(p.vx) * 0.4;
          }
          if (p.x > pw - p.r) {
            p.x = pw - p.r;
            p.vx = -Math.abs(p.vx) * 0.4;
          }
          if (p.y > ph - p.r) {
            p.y = ph - p.r;
            if (p.vy > 0) p.vy *= -0.32;
            p.vx *= 0.97;
            p.w = mix(p.w, p.vx / p.r, 0.3);
          }
        });
      for (const b of balls)
        if (Math.hypot(b.vx, b.vy) < 0.7) {
          b.vx *= 0.8;
          b.vy *= 0.8;
          b.w *= 0.8;
        }
    };
    const drawPile = () => {
      pg.setTransform(D, 0, 0, D, 0, 0);
      pg.clearRect(0, 0, pw, ph);
      for (const b of balls) if (b.y > -b.r * 2) star(pg, { x: b.x, y: b.y, s: b.r * 2, rx: 0.34, ry: -0.3, rz: b.a });
    };
    end.addEventListener(
      "pointermove",
      (e) => {
        const r = pile.getBoundingClientRect();
        pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
      },
      on,
    );
    end.addEventListener(
      "pointerleave",
      () => {
        pointer = null;
        rest = 0;
      },
      on,
    );
    const seen = new IntersectionObserver(
      ([e]) => {
        if (e.intersectionRatio >= 0.3 && !alive) {
          alive = true;
          rest = 0;
          setup();
          if (calm) {
            for (let i = 0; i < 700; i++) physics();
            drawPile();
          }
        } else if (!e.isIntersecting) {
          alive = false;
          pg.clearRect(0, 0, pw, ph);
        }
      },
      { threshold: [0, 0.3] },
    );

    /** One picture, no movement. */
    const still = () => {
      read1(0.62);
      follow2(0.5);
      const at = center(spot);
      sky.style.position = "absolute";
      g.setTransform(D, 0, 0, D, 0, 0);
      g.clearRect(0, 0, W, H);
      star(g, { x: at.x, y: at.y + window.scrollY, s: heroSize(), rx: 0.34, ry: -0.42, rz: -0.12 });
    };

    let raf = 0;
    let last = 0;
    let acc = 0;
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      time += dt / 1000;
      const y = window.scrollY;
      s += (y - s) * (1 - Math.exp(-dt / 90));
      if (Math.abs(y - s) < 0.3) s = y;
      frame();
      if (alive && (pointer || rest < 40)) {
        rest = balls.every((b) => b.y > 0 && Math.hypot(b.vx, b.vy) < 0.8) ? rest + 1 : 0;
        acc += dt;
        for (let n = 0; acc >= 16.6 && n < 3; n++) {
          physics();
          acc -= 16.6;
        }
        drawPile();
      }
      raf = requestAnimationFrame(loop);
    };

    const layout = () => {
      measure();
      drawnAt = -1;
      dirty = null;
      if (calm) still();
    };
    window.addEventListener(
      "resize",
      () => {
        layout();
        if (alive) {
          rest = 0;
          setup();
        }
      },
      on,
    );
    window.addEventListener(
      "pointermove",
      (e) => {
        mx = e.clientX / window.innerWidth - 0.5;
        my = e.clientY / window.innerHeight - 0.5;
      },
      on,
    );
    // Letters change size when the font arrives, and with them where each word stands.
    void document.fonts.ready.then(() => {
      if (off.signal.aborted) return;
      layout();
      s = window.scrollY;
      seen.observe(end);
      if (!calm) raf = requestAnimationFrame(loop);
    });

    return () => {
      off.abort();
      window.clearTimeout(quiet);
      seen.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas ref={skyRef} className={styles.sky} aria-hidden="true" />;
}
