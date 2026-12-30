import { LETTERS } from "./letters";

/**
 * Stickers on a folder (SEEUN, 2026-12-30). Places are kept in the folder drawing's own units
 * (480 wide), so a folder looks the same on a card, in the list and where it is decorated.
 */
export const STICKER_KINDS = [
  { kind: "star", label: "하늘색 별", w: 92, h: 92 },
  { kind: "starBlack", label: "검은 별", w: 92, h: 92 },
  { kind: "logo", label: "SlideCue 로고", w: 158, h: 46 },
  { kind: "badge", label: "별 배지", w: 88, h: 88 },
  { kind: "mic", label: "마이크", w: 66, h: 88 },
  { kind: "bubble", label: "말풍선", w: 100, h: 78 },
  { kind: "voice", label: "목소리", w: 104, h: 62 },
  { kind: "slide", label: "슬라이드", w: 106, h: 78 },
  { kind: "watch", label: "스톱워치", w: 74, h: 86 },
  { kind: "smile", label: "웃는 얼굴", w: 82, h: 82 },
  { kind: "medal", label: "메달", w: 70, h: 94 },
  { kind: "good", label: "잘했어요 도장", w: 90, h: 90 },
  { kind: "final", label: "최종", w: 92, h: 48 },
  { kind: "realFinal", label: "진짜 최종", w: 136, h: 48 },
] as const;

export type ShapeKind = (typeof STICKER_KINDS)[number]["kind"];
export type LetterColor = "black" | "key";
/** A letter, digit or sign in one of two colours, e.g. "abc:key:A". */
export type LetterKind = `abc:${LetterColor}:${string}`;
export type StickerKind = ShapeKind | LetterKind;

export const LETTER_KEYS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?&"];
export const letterKind = (color: LetterColor, letter: string): LetterKind => `abc:${color}:${letter}`;
export const isLetter = (kind: StickerKind): kind is LetterKind => kind.startsWith("abc:");
export const letterOf = (kind: LetterKind) => kind.slice(kind.lastIndexOf(":") + 1);
export const letterColor = (kind: LetterKind) => kind.split(":")[1] as LetterColor;

export interface Sticker {
  id: string;
  kind: StickerKind;
  /** Its middle. */
  x: number;
  y: number;
  /** 1 = as drawn. */
  size: number;
  /** Degrees, clockwise. */
  turn: number;
}

export const MAX_STICKERS = 60;
export const MIN_SIZE = 0.5;
export const MAX_SIZE = 2.4;

/** The folder's front, a little inside its edges: a sticker lies wholly on it. */
const FRONT = { left: 12, right: 468, top: 36, bottom: 262 };

export function stickerBox(kind: StickerKind): { label: string; w: number; h: number } {
  if (isLetter(kind)) return { label: letterOf(kind), w: LETTERS[letterOf(kind)]?.w ?? 60, h: 67 };
  return STICKER_KINDS.find((s) => s.kind === kind) ?? STICKER_KINDS[0];
}

/** Let go here, is it on the folder? Its middle decides. */
export const onFolder = ({ x, y }: { x: number; y: number }) => x >= 0 && x <= 480 && y >= 0 && y <= 270;

const between = (value: number, low: number, high: number) =>
  low > high ? (low + high) / 2 : Math.min(high, Math.max(low, value));

/** Moved just far enough that nothing sticks out over the folder's edge. */
export function settle(sticker: Sticker): Sticker {
  const box = stickerBox(sticker.kind);
  const size = between(sticker.size, MIN_SIZE, MAX_SIZE);
  const a = (sticker.turn * Math.PI) / 180;
  const halfW = ((Math.abs(Math.cos(a)) * box.w + Math.abs(Math.sin(a)) * box.h) * size) / 2;
  const halfH = ((Math.abs(Math.sin(a)) * box.w + Math.abs(Math.cos(a)) * box.h) * size) / 2;
  return {
    ...sticker,
    size,
    turn: ((((sticker.turn + 180) % 360) + 360) % 360) - 180,
    x: between(sticker.x, FRONT.left + halfW, FRONT.right - halfW),
    y: between(sticker.y, FRONT.top + halfH, FRONT.bottom - halfH),
  };
}

/** The one touched last lies on top. */
export const placeOnTop = (stickers: Sticker[], sticker: Sticker): Sticker[] => [
  ...stickers.filter((s) => s.id !== sticker.id),
  settle(sticker),
];

/** Size and turn after its corner, once at `from`, was pulled to `to`; near an upright it snaps to it. */
export function pullCorner(
  sticker: Sticker,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Pick<Sticker, "size" | "turn"> {
  const reach = (p: { x: number; y: number }) => Math.max(1, Math.hypot(p.x - sticker.x, p.y - sticker.y));
  const angle = (p: { x: number; y: number }) => (Math.atan2(p.y - sticker.y, p.x - sticker.x) * 180) / Math.PI;
  const turn = sticker.turn + angle(to) - angle(from);
  const upright = Math.round(turn / 90) * 90;
  return {
    size: between((sticker.size * reach(to)) / reach(from), MIN_SIZE, MAX_SIZE),
    turn: Math.abs(turn - upright) < 4 ? upright : turn,
  };
}

/**
 * Where a tapped letter goes: right after the letter stuck last, at its size, so a word can be tapped out;
 * on to a new line when the row is full. undefined when the folder has no room left below.
 */
export function nextLetter(stickers: Sticker[], kind: LetterKind): Pick<Sticker, "x" | "y" | "size"> | undefined {
  const width = stickerBox(kind).w;
  const last = stickers[stickers.length - 1];
  if (!last || !isLetter(last.kind)) return { x: FRONT.left + 14 + (width / 2) * 0.8, y: 88, size: 0.8 }; // about nine letters a line
  const size = last.size;
  // The white edges overlap a little, as on a hand-made poster.
  const x = last.x + ((stickerBox(last.kind).w + width) / 2 - 5) * size;
  if (x + (width / 2) * size <= FRONT.right) return { x, y: last.y, size };
  const y = last.y + 66 * size;
  return y + 34 * size > FRONT.bottom ? undefined : { x: FRONT.left + 14 + (width / 2) * size, y, size };
}

/** Tried in this order: the middle, the corners, then the places between. */
const SPOTS = [
  [240, 150], [110, 95], [370, 205], [110, 205], [370, 95],
  [240, 215], [240, 85], [70, 150], [410, 150], [175, 205], [305, 205],
].map(([x, y]) => ({ x, y }));

/** Where a tapped sticker lands: the first place where it covers nothing, else the one with the most room. */
export function freeSpot(stickers: Sticker[], kind: StickerKind): Pick<Sticker, "x" | "y"> {
  const box = stickerBox(kind);
  const room = (spot: { x: number; y: number }) => {
    const at = settle({ id: "", kind, ...spot, size: 1, turn: 0 });
    return Math.min(
      0,
      ...stickers.map((s) => {
        const other = stickerBox(s.kind);
        return Math.max(
          Math.abs(at.x - s.x) - (box.w + other.w * s.size) / 2,
          Math.abs(at.y - s.y) - (box.h + other.h * s.size) / 2,
        );
      }),
    );
  };
  return SPOTS.reduce((best, spot) => (room(spot) > room(best) ? spot : best));
}
