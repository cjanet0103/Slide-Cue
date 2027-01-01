"use client";

import { useEffect, useRef } from "react";
import { SYMBOL_PATH } from "@/components/brand/Logo";
import { HEARD_BARS, REST_BARS } from "@/components/brand/starBars";
import { linePath } from "@/lib/linePath";
import paceStyles from "@/components/editor/PaceBadge.module.css";
import { BANG, DONE, drawDday } from "./dDay";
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

export function LandingMotion() {
  const skyRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const sky = skyRef.current;
    const g = sky?.getContext("2d");
    const root = sky?.closest("main");
    if (!sky || !g || !root) return;
    const part = (name: string) => root.querySelector<HTMLElement>(`[data-l="${name}"]`)!;
    const end = part("end");
    const days = part("days") as HTMLCanvasElement;
    const dg = days.getContext("2d")!;
    const dial = part("dial");
    const stage = part("stage");
    const spot = part("spot");
    const rows = [...root.querySelectorAll<HTMLElement>("[data-row]")];
    const slots = rows.map((r) => r.querySelector<HTMLElement>("[data-slot]")!);

    const curve = root.querySelector<SVGPathElement>('[data-l="curve"]')!;
    const chart = curve.ownerSVGElement!;
    const curveLong = curve.getTotalLength();
    const fast = part("fast");
    const slideBars = [...root.querySelectorAll<HTMLElement>("[data-bar]")];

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
    /** The laptop grows to its full size slowly, from coming into the window until well into the first slide (SEEUN: softly, its keyboard to be seen). */
    const grow = (u: number) => {
      const k = W > 600 ? mix(0.76, 1, ease(u)) : 1;
      laptop.style.transform = k < 1 ? `translateX(-50%) scale(${k})` : "";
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
      const glass = laptop.firstElementChild as HTMLElement;
      const desk = glass.firstElementChild as HTMLElement;
      desk.style.setProperty("--shrink", String(glass.clientWidth / desk.offsetWidth));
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
    /** How far the laptop has grown (0 to 1). It goes after the scroll slowly, so a quick turn of the wheel never makes it jump. */
    let grown = -1;
    let passed = 0;
    let time = 0;
    let mx = 0;
    let my = 0;
    let dirty: [number, number, number, number] | null = null;
    /** In the results the star draws the pace curve first, then goes from finding to finding. */
    const DRAWN = 0.44;
    const STEP = [0.56, 0.7, 0.84];
    const HOP = 0.11;
    /** Where the curve's end is once so much of it is drawn. */
    const penAt = (u: number) => {
      const q = curve.getPointAtLength(curveLong * u);
      const r = chart.getBoundingClientRect();
      const { width, height } = chart.viewBox.baseVal;
      return { far: q.x / width, spot: { x: r.left + (q.x / width) * r.width, y: r.top + (q.y / height) * r.height, s: 30 } };
    };
    const frame = () => {
      const { a, b, c } = scenes;
      const seg = (p: number, q: number) => clamp((s - p) / (q - p));
      const a1 = a.t + a.L * 0.03;
      const a0 = a.t + a.L * 0.07;
      const a2 = a.t + a.L * 0.87;
      const b1 = b.t + b.L * 0.06;
      const b2 = b.t + b.L * 0.9;
      const c1 = c.t + c.L * 0.1;
      const c2 = c.t + c.L * 0.72;
      const c3 = c.t + c.L;
      // Only the hanging star moves by itself; everything else changes with the scroll.
      const goal = seg(a.t - H * 0.55, a.t + a.L * 0.24);
      const before = grown;
      grown = grown < 0 ? goal : grown + (goal - grown) * (1 - Math.exp(-passed / 260));
      if (Math.abs(goal - grown) < 0.001) grown = goal;
      if (s === drawnAt && s >= a1 && grown === before) return;
      drawnAt = s;
      const near = (q: { t: number; L: number }) => s > q.t - H * 1.2 && s < q.t + q.L + H * 1.2;
      const said1 = seg(a0, a2);
      if (near(a)) grow(grown);
      const said2 = seg(c1, c2);
      const h1 = near(a) ? read1(said1) : { x: 0, y: -999, s: 30 };
      const h2 = near(c) ? follow2(said2) : { x: 0, y: -999, s: 20 };
      stage.classList.toggle(styles.turned, said2 >= 1);
      const u2 = seg(b1, b2);
      const pen = penAt(ease(clamp(u2 / DRAWN)));
      if (near(b)) {
        chart.style.clipPath = `inset(-9px ${(1 - pen.far) * 100}% -9px -9px)`;
        fast.classList.toggle(styles.off, pen.far < 0.34);
        slideBars.forEach((e, i) => e.classList.toggle(styles.waiting, pen.far < (i + 0.4) / slideBars.length));
        rows.forEach((r, i) => r.classList.toggle(styles.waiting, u2 < STEP[i] - 0.02));
      }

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
      else if (s < b1) o = drop(h1, penAt(0).spot, seg(a2, b1), W * 0.13);
      else if (s < b2) {
        // The next finding still ahead, or the hop to it; 3: standing at the last one.
        const i = STEP.findIndex((at) => u2 < at);
        const A = i === 0 ? pen.spot : center(slots[i < 0 ? 2 : i - 1]);
        o = { ...A, rx: 0, ry: 0, rz: i === 0 ? pen.far * TAU * 2 : 0 };
        const u = i < 0 ? 0 : clamp((u2 - STEP[i] + HOP) / HOP);
        if (u > 0) {
          const B = center(slots[i]);
          const lift = Math.sin(Math.PI * u) * H * (i ? 0.05 : 0.09);
          o = { x: mix(A.x, B.x, ease(u)), y: mix(A.y, B.y, u * u) - lift, s: mix(A.s, B.s, u), rx: TAU * u, ry: 0, rz: 0 };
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

    /* ---- the days until the talk ---- */
    /** Seconds into the countdown; below 0 it isn't on the screen. */
    let day = -1;
    const look = { key: FACE, ink: getComputedStyle(end).color, font: "", shape };
    const countDown = (dt: number) => {
      if (day < 0 || day > DONE) return;
      day += dt / 1000;
      const box = end.getBoundingClientRect();
      const at = dial.getBoundingClientRect();
      const [w, h] = [Math.round(box.width * D), Math.round(box.height * D)];
      if (days.width !== w || days.height !== h) [days.width, days.height] = [w, h];
      dg.setTransform(D, 0, 0, D, 0, 0);
      dg.clearRect(0, 0, box.width, box.height);
      drawDday(dg, day, at.left - box.left + at.width / 2, at.top - box.top + at.height / 2, at.height, box.height, look);
      // The words below hop when the star lands.
      end.classList.toggle(styles.bang, day >= BANG && day < DONE);
    };
    const again = () => {
      day = 0;
    };
    if (!calm) {
      end.classList.add(styles.counting);
      dial.addEventListener("click", again, on);
    }
    const seen = new IntersectionObserver(
      ([e]) => {
        if (e.intersectionRatio >= 0.55 && day < 0) again();
        else if (!e.isIntersecting) {
          day = -1;
          dg.clearRect(0, 0, days.width, days.height);
        }
      },
      { threshold: [0, 0.55] },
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
    const loop = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      time += dt / 1000;
      passed = dt;
      const y = window.scrollY;
      s += (y - s) * (1 - Math.exp(-dt / 90));
      if (Math.abs(y - s) < 0.3) s = y;
      frame();
      countDown(dt);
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
        if (day > DONE) day = DONE; // drawn once more in the new size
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
      if (calm) return;
      look.font = getComputedStyle(end).fontFamily;
      seen.observe(end);
      raf = requestAnimationFrame(loop);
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
