"use client";

import { useState } from "react";
import { smoothPath } from "@/lib/curve";
import { PASSED_BY_MS, type SlideResult } from "@/lib/results";
import { formatDuration } from "@/lib/timing";
import { slideLabel } from "@/hooks/useSlideTitles";
import styles from "./PaceChart.module.css";

interface Props {
  slides: SlideResult[];
  titles: string[];
  onFocusSlide: (index: number) => void;
}

/** The graph reaches this far each way (pace.ts: 1 is the edge of what is easy to listen to); beyond it the curve stays at the edge. */
const REACH = 3;
/** Height in % for a pace; leaves room for the curve to swing round its highest and lowest points. */
const heightOf = (pace: number) => 50 - (Math.max(-REACH, Math.min(REACH, pace)) / REACH) * 38;
/** Up to this many slides have room for their time over the bar; more show it in the box. */
const TIMED = 7;
/** Up to this many slides have room for a number each; with more, only every second or third is written. */
const NUMBERED = 20;
const BAND = { top: `${heightOf(1)}%`, height: `${heightOf(-1) - heightOf(1)}%` };

/**
 * How fast the talk went, as one curve over a band that is easy to listen to, and below it, apart
 * from the curve, how long each slide took, as bars. Pointing at a slide, or pressing it, says both in a small box.
 */
export function PaceChart({ slides, titles, onFocusSlide }: Props) {
  const [shown, setShown] = useState<number | null>(null);

  // No script to tell a pace from: only the times.
  if (slides.every((s) => s.pace === null))
    return (
      <ul className={styles.times}>
        {slides.map((s) => (
          <li key={s.slide}>
            <button type="button" className={styles.name} onClick={() => onFocusSlide(s.slide)}>
              <SlideName titles={titles} slide={s.slide} />
            </button>
            <span>{formatDuration(s.ms)}</span>
          </li>
        ))}
      </ul>
    );

  const stayed = slides.filter((s) => s.pace !== null || s.ms >= PASSED_BY_MS);
  const longest = Math.max(...stayed.map((s) => s.ms));
  const step = 100 / stayed.length;
  const points = stayed.map((s, i) => ({ s, x: (i + 0.5) * step, y: heightOf(paceAt(stayed, i)), bar: s.ms / longest }));
  // One more point past each side, so the curve runs out of the graph.
  const curve = smoothPath([{ x: -step / 2, y: points[0].y }, ...points, { x: 100 + step / 2, y: points[points.length - 1].y }]);
  const timed = points.length <= TIMED;
  const every = Math.ceil(points.length / NUMBERED);
  const point = points.find((p) => p.s.slide === shown);

  return (
    <figure className={styles.chart} aria-label="말 빠르기와 시간">
      <figcaption className={styles.caption}>
        말 빠르기와 시간
        <span className={styles.legend}>
          <span data-line>말 빠르기</span>
          <span data-bar>걸린 시간</span>
        </span>
      </figcaption>
      <div className={styles.body}>
        <div className={styles.scale} aria-hidden="true">
          <span>빠름</span>
          <span>
            듣기 편한
            <br />
            빠르기
          </span>
          <span>느림</span>
        </div>
        <div className={styles.plot}>
          <div className={styles.field} aria-hidden="true">
            <div className={styles.band} style={BAND} />
          </div>
          <div className={styles.columns} data-many={points.length > TIMED || undefined}>
            {points.map(({ s, bar }, i) => (
              <button
                key={s.slide}
                type="button"
                className={styles.column}
                aria-label={`${slideLabel(titles, s.slide)}: ${s.pace === null ? "" : `${tell(s.pace)}, `}${formatDuration(s.ms)}`}
                data-shown={s.slide === shown || undefined}
                onPointerEnter={(e) => e.pointerType === "mouse" && setShown(s.slide)}
                onPointerLeave={(e) => e.pointerType === "mouse" && setShown(null)}
                onFocus={() => setShown(s.slide)}
                onBlur={() => setShown(null)}
                onClick={() => {
                  setShown(s.slide);
                  onFocusSlide(s.slide);
                }}
              >
                <span className={styles.bar} style={{ height: `calc(var(--longest) * ${bar})` }}>
                  {timed && <span className={styles.time}>{formatDuration(s.ms)}</span>}
                </span>
                {i % every === 0 && `S${s.slide + 1}`}
              </button>
            ))}
          </div>
          <div className={styles.drawing}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path d={curve} />
            </svg>
            {point && (
              <>
                <span className={styles.marker} style={{ left: `${point.x}%`, top: `${point.y}%` }} />
                {/* Shifted by its own place, so it never leaves the graph; below the point, clear of the curve's dips */}
                <div
                  className={styles.box}
                  style={{
                    left: `${point.x}%`,
                    transform: `translateX(-${point.x}%)`,
                    top: `calc(${point.y}% + 18px)`,
                  }}
                >
                  <b>
                    <SlideName titles={titles} slide={point.s.slide} />
                  </b>
                  <dl>
                    {point.s.pace !== null && (
                      <>
                        <dt>빠르기</dt>
                        <dd>{tell(point.s.pace)}</dd>
                      </>
                    )}
                    <dt>시간</dt>
                    <dd>{formatDuration(point.s.ms)}</dd>
                  </dl>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </figure>
  );
}

/** A slide with no pace of its own (no script, nothing heard) lets the curve run straight on between its neighbours. */
function paceAt(slides: SlideResult[], i: number): number {
  const own = slides[i].pace;
  if (own !== null) return own;
  const before = slides.findLastIndex((s, j) => j < i && s.pace !== null);
  const after = slides.findIndex((s, j) => j > i && s.pace !== null);
  if (before < 0) return slides[after].pace!;
  if (after < 0) return slides[before].pace!;
  return slides[before].pace! + ((slides[after].pace! - slides[before].pace!) * (i - before)) / (after - before);
}

/** 슬라이드 2 문제 정의 */
export function SlideName({ titles, slide }: { titles: string[]; slide: number }) {
  return (
    <>
      <span className={styles.number}>슬라이드 {slide + 1}</span>
      {titles[slide] && <> {titles[slide]}</>}
    </>
  );
}

/** Only how fast the words came: what was added or left out stands with the sentences below. */
function tell(pace: number): string {
  if (Math.abs(pace) <= 1) return "듣기 편한 빠르기예요";
  return `듣기 편한 빠르기보다 ${Math.abs(pace) > REACH ? "많이" : "조금"} ${pace > 0 ? "빨라요" : "느려요"}`;
}
