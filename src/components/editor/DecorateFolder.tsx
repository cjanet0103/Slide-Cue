"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { newId, renameFolder, saveStickers, type Folder } from "@/lib/db";
import {
  freeSpot,
  isLetter,
  LETTER_KEYS,
  letterKind,
  MAX_STICKERS,
  nextLetter,
  onFolder,
  placeOnTop,
  pullCorner,
  settle,
  STICKER_KINDS,
  stickerBox,
  type LetterColor,
  type Sticker,
  type StickerKind,
} from "@/lib/stickers";
import { Button } from "@/components/ui/Button";
import { ArrowLeftIcon, PencilIcon, RedoIcon, UndoIcon } from "@/components/ui/Icons";
import { FOLDER_VIEW, FolderArt } from "./FolderArt";
import { StickerArt, stickerPlace } from "./StickerArt";
import page from "./Settings.module.css";
import styles from "./DecorateFolder.module.css";

type Point = { x: number; y: number };

/** What the pointer is doing: carrying a sticker (from the sheet or on the folder), or pulling its corner. */
type Drag =
  | { type: "carry"; sticker: Sticker; grip: Point; from: Point; fresh: boolean; moved: boolean }
  | { type: "corner"; sticker: Sticker; from: Point };

/** Pixels before a press becomes a drag. */
const SLACK = 5;
const COLORS: { value: LetterColor; label: string }[] = [
  { value: "black", label: "검은 글자" },
  { value: "key", label: "하늘색 글자" },
];

/**
 * 폴더 꾸미기, a page of its own (SEEUN, 2026-12-30). A sticker is dragged or tapped onto the folder, then moved,
 * pulled by its corner to resize and turn, and comes off with ✕ or when dropped outside. The name is typed in where
 * it stands. Everything is kept at once: 완료 only goes back.
 */
export function DecorateFolder({ folder, onBack }: { folder: Folder; onBack: () => void }) {
  const [stickers, setStickers] = useState<Sticker[]>(folder.stickers ?? []);
  const [past, setPast] = useState<Sticker[][]>([]);
  /** What was undone, the last one at the end; a new change empties it. */
  const [future, setFuture] = useState<Sticker[][]>([]);
  const [picked, setPicked] = useState<string | null>(null);
  /** The sticker in the hand, as it looks right now. */
  const [held, setHeld] = useState<Sticker | null>(null);
  const [name, setName] = useState(folder.name);
  const [failed, setFailed] = useState(false);
  const [sheet, setSheet] = useState<"shapes" | "letters">("shapes");
  const [color, setColor] = useState<LetterColor>("black");
  const drag = useRef<Drag | null>(null);
  const stage = useRef<SVGSVGElement>(null);

  const onSheet: { kind: StickerKind; label: string }[] =
    sheet === "shapes" ? [...STICKER_KINDS] : LETTER_KEYS.map((l) => ({ kind: letterKind(color, l), label: l }));
  const full = stickers.length >= MAX_STICKERS;

  const keep = (saving: Promise<void>) =>
    saving.then(
      () => {
        setFailed(false);
        return true;
      },
      () => {
        setFailed(true);
        return false;
      },
    );
  const store = (next: Sticker[]) => {
    setStickers(next);
    void keep(saveStickers(folder.id, next));
  };
  /** An empty name goes back to the old one. */
  const keepName = async () => {
    const next = name.trim();
    setName(next || folder.name);
    return !next || next === folder.name || keep(renameFolder(folder.id, next));
  };
  const change = (next: Sticker[]) => {
    setPast([...past, stickers]);
    setFuture([]);
    store(next);
  };
  const takeOff = (id: string) => {
    setPicked(null);
    change(stickers.filter((s) => s.id !== id));
  };
  const undo = () => {
    setPicked(null);
    setFuture([...future, stickers]);
    store(past[past.length - 1]);
    setPast(past.slice(0, -1));
  };
  const redo = () => {
    setPicked(null);
    setPast([...past, stickers]);
    store(future[future.length - 1]);
    setFuture(future.slice(0, -1));
  };

  /** The pointer in the folder drawing's units. */
  const point = (e: { clientX: number; clientY: number }): Point => {
    const box = stage.current!.getBoundingClientRect();
    const unit = 480 / box.width;
    return { x: (e.clientX - box.left) * unit, y: (e.clientY - box.top) * unit - 18 };
  };

  const pick = (e: PointerEvent<Element>, next: Drag) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = next;
  };

  const onMove = (e: PointerEvent<Element>) => {
    const d = drag.current;
    if (!d) return;
    const at = point(e);
    if (d.type === "corner") {
      setHeld({ ...d.sticker, ...pullCorner(d.sticker, d.from, at) });
      return;
    }
    const pixels = (Math.hypot(at.x - d.from.x, at.y - d.from.y) * stage.current!.getBoundingClientRect().width) / 480;
    if (!d.moved && pixels < SLACK) return;
    d.moved = true;
    setHeld({ ...d.sticker, x: at.x - d.grip.x, y: at.y - d.grip.y });
  };

  const onUp = (e: PointerEvent<Element>) => {
    const d = drag.current;
    if (d?.type === "carry" && d.fresh && d.moved) (e.currentTarget as HTMLElement).dataset.dragged = "1";
    drag.current = null;
    setHeld(null);
    if (!d || !held) return;
    if (d.type === "carry" && !onFolder(held)) {
      // Dropped outside: a new one was never stuck, an old one is peeled off.
      if (!d.fresh) takeOff(held.id);
      return;
    }
    change(placeOnTop(stickers, held));
    setPicked(held.id);
  };

  const onCancel = () => {
    drag.current = null;
    setHeld(null);
  };

  const fromSheet = (kind: StickerKind): Sticker => ({ id: newId(), kind, x: 240, y: 150, size: 1, turn: 0 });

  /** A tap, or Enter on the sheet: onto the next free spot (a letter: after the last one), a little askew like by hand. */
  const stick = (kind: StickerKind) => {
    if (full) return;
    const n = stickers.length;
    const written = isLetter(kind) && nextLetter(stickers, kind);
    const sticker: Sticker = written
      ? { ...fromSheet(kind), ...written, turn: [-4, 3, -2, 4][n % 4] }
      : { ...fromSheet(kind), ...freeSpot(stickers, kind), turn: [-8, 6, -4, 10][n % 4] };
    change(placeOnTop(stickers, sticker));
    setPicked(sticker.id);
  };

  const onKey = (e: KeyboardEvent, s: Sticker) => {
    const step = e.shiftKey ? 20 : 5;
    const moves: Record<string, Partial<Sticker>> = {
      ArrowLeft: { x: s.x - step },
      ArrowRight: { x: s.x + step },
      ArrowUp: { y: s.y - step },
      ArrowDown: { y: s.y + step },
      "+": { size: s.size * 1.1 },
      "=": { size: s.size * 1.1 },
      "-": { size: s.size / 1.1 },
      "[": { turn: s.turn - 10 },
      "]": { turn: s.turn + 10 },
    };
    if (e.key === "Delete" || e.key === "Backspace") takeOff(s.id);
    else if (e.key === "Escape") setPicked(null);
    // In place, not on top: moving it in the list would lose the keyboard's focus.
    else if (moves[e.key]) change(stickers.map((o) => (o.id === s.id ? settle({ ...o, ...moves[e.key] }) : o)));
    else return;
    e.preventDefault();
  };

  // While held it stays where it is in the list, or the browser would drop the pointer; it comes on top when let go.
  const shown = held && !stickers.some((s) => s.id === held.id) ? [...stickers, held] : stickers;
  const chosen = held ?? stickers.find((s) => s.id === picked);
  const leaving = held !== null && !onFolder(held);

  return (
    <div className={page.page}>
      <header className={`${page.top} ${styles.wide}`}>
        <button type="button" className={page.back} onClick={onBack} aria-label="뒤로" title="뒤로">
          <ArrowLeftIcon />
        </button>
        <h1 className={page.title}>폴더 꾸미기</h1>
        <div className={styles.tools}>
          <button type="button" className={styles.tool} disabled={past.length === 0} onClick={undo} aria-label="되돌리기" title="되돌리기">
            <UndoIcon width={20} height={20} />
          </button>
          <button type="button" className={styles.tool} disabled={future.length === 0} onClick={redo} aria-label="다시 하기" title="다시 하기">
            <RedoIcon width={20} height={20} />
          </button>
          <Button
            variant="ghost"
            disabled={stickers.length === 0}
            onClick={() => {
              setPicked(null);
              change([]);
            }}
          >
            모두 떼기
          </Button>
        </div>
      </header>

      {failed && (
        <p className={`${styles.failed} ${styles.wide}`} role="alert">
          저장하지 못했어요. 한 번 더 고쳐 보세요.
        </p>
      )}

      <div className={`${styles.desk} ${styles.wide}`}>
        <section className={styles.stage} aria-label={folder.name} onPointerDown={() => setPicked(null)}>
          <div className={styles.folder}>
            <FolderArt />
            <svg ref={stage} viewBox={FOLDER_VIEW} className={styles.stickers}>
              {shown.map((one) => {
                const s = held?.id === one.id ? held : one;
                return (
                  <g
                    key={s.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`${stickerBox(s.kind).label} 스티커`}
                    aria-pressed={picked === s.id}
                    className={`${styles.stuck} ${held?.id === s.id ? styles.held : ""} ${leaving && held?.id === s.id ? styles.leaving : ""}`}
                    transform={stickerPlace(s)}
                    onFocus={() => setPicked(s.id)}
                    onKeyDown={(e) => onKey(e, s)}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setPicked(s.id);
                      const at = point(e);
                      pick(e, { type: "carry", sticker: s, grip: { x: at.x - s.x, y: at.y - s.y }, from: at, fresh: false, moved: false });
                    }}
                    onPointerMove={onMove}
                    onPointerUp={onUp}
                    onPointerCancel={onCancel}
                  >
                    <StickerArt kind={s.kind} />
                  </g>
                );
              })}
              {chosen && !leaving && (
                <Frame
                  sticker={chosen}
                  onOff={() => takeOff(chosen.id)}
                  corner={{
                    onPointerDown: (e) => {
                      e.stopPropagation();
                      pick(e, { type: "corner", sticker: chosen, from: point(e) });
                    },
                    onPointerMove: onMove,
                    onPointerUp: onUp,
                    onPointerCancel: onCancel,
                  }}
                />
              )}
            </svg>
          </div>
          <label className={styles.name} onPointerDown={(e) => e.stopPropagation()}>
            {/* The same letters, unseen, make the box as wide as the name */}
            <span className={styles.nameText} aria-hidden="true">
              {name || "폴더 이름"}
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              onFocus={() => setPicked(null)}
              onBlur={() => void keepName()}
              // Enter that only finishes a Korean letter must not end the typing.
              onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && e.currentTarget.blur()}
              placeholder="폴더 이름"
              aria-label="폴더 이름"
              maxLength={60}
            />
            <PencilIcon width={16} height={16} />
          </label>
          <p className={styles.hint}>
            {leaving
              ? "여기서 놓으면 떼어져요"
              : stickers.length === 0
                ? "스티커를 끌어다 붙여 보세요"
                : "모서리를 끌면 크기와 각도가 바뀌어요"}
          </p>
          <Button variant="primary" className={styles.done} onClick={() => void keepName().then((kept) => kept && onBack())}>
            완료
          </Button>
        </section>

        <section className={styles.sheet} aria-labelledby="sticker-sheet">
          <h2 id="sticker-sheet" className={styles.sheetTitle}>
            스티커
          </h2>
          {full && <p className={styles.full}>한 폴더에 {MAX_STICKERS}개까지 붙일 수 있어요</p>}
          <div className={styles.tabs} role="tablist" aria-label="스티커 종류">
            {(["shapes", "letters"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={sheet === tab}
                className={styles.tab}
                onClick={() => setSheet(tab)}
              >
                {tab === "shapes" ? "모양" : "알파벳"}
              </button>
            ))}
          </div>
          {sheet === "letters" && (
            <div className={styles.colors} role="group" aria-label="글자 색">
              {COLORS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  className={styles.color}
                  data-color={value}
                  aria-label={label}
                  aria-pressed={color === value}
                  onClick={() => setColor(value)}
                />
              ))}
            </div>
          )}
          <ul className={`${styles.kinds} ${sheet === "letters" ? styles.letters : ""}`}>
            {onSheet.map(({ kind, label }) => (
              <li key={kind}>
                <button
                  type="button"
                  className={styles.kind}
                  aria-label={`${label} 붙이기`}
                  disabled={full}
                  onPointerDown={(e) => {
                    const at = point(e);
                    pick(e, { type: "carry", sticker: { ...fromSheet(kind) }, grip: { x: 0, y: 0 }, from: at, fresh: true, moved: false });
                  }}
                  onPointerMove={onMove}
                  onPointerUp={onUp}
                  onPointerCancel={onCancel}
                  onClick={(e) => {
                    // After a drag the browser still sends a click; the folder already has that sticker.
                    if (e.currentTarget.dataset.dragged) delete e.currentTarget.dataset.dragged;
                    else stick(kind);
                  }}
                >
                  <svg viewBox={isLetter(kind) ? "-46 -42 92 84" : "-80 -50 160 100"} aria-hidden="true">
                    <StickerArt kind={kind} />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}

/** Around the chosen sticker: ✕ takes it off, the corner resizes and turns it. Both keep their size. */
function Frame({
  sticker,
  onOff,
  corner,
}: {
  sticker: Sticker;
  onOff: () => void;
  corner: Record<"onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel", (e: PointerEvent<Element>) => void>;
}) {
  const box = stickerBox(sticker.kind);
  const w = (box.w * sticker.size) / 2 + 6;
  const h = (box.h * sticker.size) / 2 + 6;
  return (
    <g transform={`translate(${sticker.x} ${sticker.y}) rotate(${sticker.turn})`}>
      <rect className={styles.frame} x={-w} y={-h} width={2 * w} height={2 * h} rx={8} />
      {/* The keyboard takes it off with Delete */}
      <g
        className={styles.off}
        transform={`translate(${-w} ${-h}) rotate(${-sticker.turn})`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={onOff}
      >
        <title>떼기</title>
        <circle className={styles.reach} r={20} />
        <circle className={styles.knob} r={11} />
        <path d="M-3.8 -3.8 3.8 3.8M3.8 -3.8 -3.8 3.8" />
      </g>
      <g className={styles.corner} transform={`translate(${w} ${h})`} {...corner}>
        <title>크기와 각도 바꾸기</title>
        <circle className={styles.reach} r={20} />
        <circle className={styles.knob} r={11} />
        <path d="M-4 -4 4 4M4 -0.5V4H-0.5M-4 0.5V-4H0.5" />
      </g>
    </g>
  );
}
