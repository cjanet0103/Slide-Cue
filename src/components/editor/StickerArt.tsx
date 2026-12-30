import type { ReactNode } from "react";
import { HORIZONTAL_PATH, SYMBOL_PATH } from "@/components/brand/Logo";
import { LETTERS } from "@/lib/letters";
import { isLetter, letterColor, letterOf, type LetterKind, type ShapeKind, type Sticker, type StickerKind } from "@/lib/stickers";
import styles from "./Stickers.module.css";

/*
 * The stickers, each drawn around 0,0 and cut out with a white edge like real ones.
 * They keep their colours on a dark screen, so they use the palette's own values, not the roles.
 */
const KEY = "var(--key)";
const BLACK = "var(--black)";
const WHITE = "var(--white)";
const GRAY = "var(--gray-200)";

const star = (color: string, scale: number, x = 0, y = 0) => (
  <path d={SYMBOL_PATH} fill={color} transform={`translate(${x} ${y}) scale(${scale})`} />
);

const word = (text: string, size: number, color: string, y = size * 0.36) => (
  <text
    textAnchor="middle"
    y={y}
    fill={color}
    stroke="none"
    fontSize={size}
    fontWeight={800}
    letterSpacing={-size * 0.03}
    fontFamily="var(--font-sans)"
  >
    {text}
  </text>
);

const bigStar = (color: string) => (
  <>
    {/* the white edge, filled in the middle too */}
    <g className={styles.edge} strokeWidth={5}>
      <path d={SYMBOL_PATH} transform="scale(2.35)" />
    </g>
    <circle r={16} fill={WHITE} />
    {star(color, 2.35)}
  </>
);

const label = (w: number, h: number, color: string, inside: ReactNode) => (
  <>
    <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={WHITE} />
    <rect x={-w / 2 + 4} y={-h / 2 + 4} width={w - 8} height={h - 8} rx={h / 2 - 4} fill={color} />
    {inside}
  </>
);

function letter(kind: LetterKind) {
  const d = LETTERS[letterOf(kind)]?.d ?? "";
  const color = letterColor(kind) === "key" ? KEY : BLACK;
  return (
    <>
      <g className={styles.edge} strokeWidth={13}>
        {/* Each outline on its own, so the holes of an A or an O are white paper too */}
        {d.split(/(?=M)/).map((outline) => (
          <path key={outline} d={outline} />
        ))}
      </g>
      {/* The thin stroke rounds the corners, like the ends of the star */}
      <path d={d} fill={color} stroke={color} strokeWidth={3} strokeLinejoin="round" />
    </>
  );
}

const ART: Record<ShapeKind, ReactNode> = {
  star: bigStar(KEY),
  starBlack: bigStar(BLACK),
  logo: label(
    158,
    46,
    BLACK,
    <path d={HORIZONTAL_PATH} fill={WHITE} transform="scale(0.68) translate(-94.869 -14.935)" />,
  ),
  badge: (
    <>
      <circle r={44} fill={WHITE} />
      <circle r={40} fill={KEY} />
      {star(BLACK, 1.5)}
    </>
  ),
  mic: (
    <>
      <g className={styles.edge} strokeWidth={8}>
        <rect x={-15} y={-39} width={30} height={48} rx={15} />
        <path d="M-25 -4V-2A25 25 0 0 0 25 -2V-4M0 23V38M-14 38H14" fill="none" strokeWidth={15} />
        <path d="M-25 -4A25 25 0 0 0 25 -4Z" />
      </g>
      <path d="M-25 -4V-2A25 25 0 0 0 25 -2V-4M0 23V38M-14 38H14" fill="none" stroke={BLACK} strokeWidth={7} strokeLinecap="round" />
      <rect x={-15} y={-39} width={30} height={48} rx={15} fill={KEY} />
      <path d="M-6 -25H6M-6 -15H6" stroke={BLACK} strokeWidth={4} strokeLinecap="round" />
    </>
  ),
  bubble: (
    <>
      <g className={styles.edge} strokeWidth={8}>
        <path d="M-24 -35H24A22 22 0 0 1 46 -13V-3A22 22 0 0 1 24 19H-6L-22 34V19H-24A22 22 0 0 1 -46 -3V-13A22 22 0 0 1 -24 -35Z" />
      </g>
      <path
        d="M-24 -35H24A22 22 0 0 1 46 -13V-3A22 22 0 0 1 24 19H-6L-22 34V19H-24A22 22 0 0 1 -46 -3V-13A22 22 0 0 1 -24 -35Z"
        fill={BLACK}
      />
      {[-20, 0, 20].map((x, i) => (
        <circle key={x} cx={x} cy={-8} r={6} fill={i === 2 ? KEY : WHITE} />
      ))}
    </>
  ),
  voice: label(
    104,
    62,
    KEY,
    <path d="M-30 -5V5M-18 -13V13M-6 -19V19M6 -9V9M18 -15V15M30 -5V5" stroke={BLACK} strokeWidth={6} strokeLinecap="round" />,
  ),
  slide: (
    <>
      <rect x={-53} y={-39} width={106} height={78} rx={14} fill={WHITE} />
      <rect x={-48} y={-34} width={96} height={68} rx={10} fill={BLACK} />
      <path d="M-34 -16H4M-34 -2H-10" stroke={WHITE} strokeWidth={7} strokeLinecap="round" />
      <path d="M-34 19H14" stroke={KEY} strokeWidth={6} strokeLinecap="round" />
      {star(KEY, 0.62, 29, 19)}
    </>
  ),
  watch: (
    <>
      <circle cy={8} r={35} fill={WHITE} />
      <path d="M0 -26V-37M-10 -37H10M26 -20L31 -25" stroke={WHITE} strokeWidth={15} strokeLinecap="round" />
      <path d="M0 -26V-37M-10 -37H10M26 -20L31 -25" stroke={BLACK} strokeWidth={7} strokeLinecap="round" />
      <circle cy={8} r={31} fill={BLACK} />
      <circle cy={8} r={23} fill={WHITE} />
      <path d="M0 8V-15A23 23 0 0 1 19.9 19.5Z" fill={KEY} />
      <path d="M0 8V-7" stroke={BLACK} strokeWidth={5} strokeLinecap="round" />
      <circle cy={8} r={4} fill={BLACK} />
    </>
  ),
  smile: (
    <>
      <circle r={41} fill={WHITE} />
      <circle r={37} fill="var(--yellow-500)" />
      <ellipse cx={-12} cy={-9} rx={4} ry={6.5} fill={BLACK} />
      <ellipse cx={12} cy={-9} rx={4} ry={6.5} fill={BLACK} />
      <path d="M-19 7A20 20 0 0 0 19 7" fill="none" stroke={BLACK} strokeWidth={5} strokeLinecap="round" />
    </>
  ),
  medal: (
    <>
      <g className={styles.edge} strokeWidth={8}>
        <path d="M-24 -43H24L10 2H-10Z" />
        <circle cy={16} r={27} />
      </g>
      <path d="M-24 -43H-4L8 0H-10Z" fill={BLACK} />
      <path d="M24 -43H4L-8 0H10Z" fill="var(--gray-600)" />
      <circle cy={16} r={27} fill={KEY} />
      {star(BLACK, 1, 0, 16)}
    </>
  ),
  good: (
    <>
      <circle r={45} fill={WHITE} />
      <circle r={38} fill="none" stroke="var(--red-500)" strokeWidth={4} />
      {word("참", 25, "var(--red-500)", -2)}
      {word("잘했어요", 16, "var(--red-500)", 19)}
    </>
  ),
  final: label(92, 48, GRAY, word("최종", 24, BLACK, 8.5)),
  realFinal: label(136, 48, KEY, word("진짜 최종", 24, BLACK, 8.5)),
};

/** One sticker, lying around 0,0; `flat` without its shadow, as on the folders in 내 발표 (SEEUN: cleaner there). */
export const StickerArt = ({ kind, flat = false }: { kind: StickerKind; flat?: boolean }) => (
  <g className={flat ? undefined : styles.sticker}>{isLetter(kind) ? letter(kind) : ART[kind]}</g>
);

/** Where a sticker lies on the folder. */
export const stickerPlace = ({ x, y, size, turn }: Sticker) => `translate(${x} ${y}) rotate(${turn}) scale(${size})`;
