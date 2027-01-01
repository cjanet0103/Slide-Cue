"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, deleteEvent, saveEvent, setTalkDay, type CalendarEvent, type Project } from "@/lib/db";
import {
  dayLabel,
  dayOf,
  daysLeft,
  dDay,
  isDay,
  itemsByDay,
  litBars,
  monthOfDay,
  nextTalk,
  shiftMonth,
  upcoming,
  weeksOf,
  type CalendarItem,
  type Day,
} from "@/lib/calendar";
import { byRecent, monthLabel, monthOf, type Month } from "@/lib/library";
import { formatClock } from "@/lib/timing";
import { SYMBOL_PATH } from "@/components/brand/Logo";
import { DayStar } from "@/components/brand/DayStar";
import { Menu } from "@/components/ui/Menu";
import { Button } from "@/components/ui/Button";
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon, CloseIcon, FileIcon, PlusIcon, UploadIcon } from "@/components/ui/Icons";
import page from "./Settings.module.css";
import { MonthPicker as DayPicker } from "./MonthPicker";
import { TimePicker } from "./TimePicker";
import styles from "./CalendarPage.module.css";

interface Props {
  projects: Project[];
  events: CalendarEvent[];
  /** Where it opens: a day, or a month ("2027-01"). */
  at: string;
  onBack: () => void;
  onOpenDeck: (id: string) => void;
  /** Uploads a new PDF for a talk on this day. */
  onNewDeck: (day: Day) => void;
}

/** What the small card is about: a new item for a day, or one that exists. */
interface Card {
  item?: CalendarItem;
  day: Day | "";
  /** A talk whose month is known but not its day. */
  deck?: Project;
  /** The box on the screen it stands beside. */
  box: DOMRect;
}

/** Shown in one day, a talk before anything else; the rest are behind 외 n개. */
const SHOWN = 2;
/** Lines in 다가오는 일정. */
const COMING = 4;
/** A press that moves less than this is a click. */
const DRAG_PX = 5;

const isTalk = (i: CalendarItem) => !!i.deck;

/** The logo's star in front of a talk, a small grey dot in front of anything else. */
const Mark = ({ talk }: { talk: boolean }) => (
  <i className={styles.mark} aria-hidden="true">
    {talk && (
      <svg viewBox="-16.5 -16.5 33 33">
        <path fill="currentColor" d={SYMBOL_PATH} />
      </svg>
    )}
  </i>
);

export function CalendarPage({ projects, events, at, onBack, onOpenDeck, onNewDeck }: Props) {
  const [today] = useState(() => dayOf(new Date()));
  const [month, setMonth] = useState<Month>(at.slice(0, 7));
  const [card, setCard] = useState<Card | null>(null);
  const [wide, setWide] = useState<Day | null>(null);
  const [failed, setFailed] = useState(false);
  const [drag, setDrag] = useState<{ id: string; name: string; talk: boolean; x: number; y: number; over: Day | null } | null>(null);
  const dragged = useRef(false);

  const days = itemsByDay(projects, events);
  const weeks = weeksOf(month);
  const thisMonth = monthOfDay(today);
  const dayless = projects.filter((p) => p.when?.length === 7 && (p.when >= thisMonth || p.when === month));
  const next = nextTalk(projects, today);
  const coming = upcoming(projects, events, today, next?.id).slice(0, COMING);
  const runs = useLiveQuery(
    () => (next ? db.runs.where("projectId").equals(next.id).sortBy("startedAt") : []),
    [next?.id],
  );
  const last = runs?.at(-1);

  const keep = (work: Promise<void>) => {
    setFailed(false);
    work.catch(() => setFailed(true));
  };
  const move = (item: { id: string; name: string; time?: string; deck?: Project }, day: Day) =>
    keep(
      item.deck
        ? setTalkDay(item.id, day, item.time)
        : saveEvent({ id: item.id, name: item.name, day, time: item.time }),
    );

  /** Mouse, pen and finger alike: press, pull onto another day, let go. */
  const press = (
    e: React.PointerEvent,
    item: { id: string; name: string; time?: string; deck?: Project },
    from: Day | null,
  ) => {
    if (e.button !== 0) return;
    const { clientX, clientY, pointerId } = e;
    dragged.current = false;
    /** The day under the pointer, "" over the talks without a day (only for talks), null anywhere else. */
    const dayUnder = (ev: PointerEvent) => {
      const at = document.elementFromPoint(ev.clientX, ev.clientY);
      if (item.deck && at?.closest("[data-undated]")) return "";
      return at?.closest<HTMLElement>("[data-day]")?.dataset.day ?? null;
    };
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!dragged.current && Math.hypot(ev.clientX - clientX, ev.clientY - clientY) < DRAG_PX) return;
      dragged.current = true;
      setDrag({ id: item.id, name: item.name, talk: !!item.deck, x: ev.clientX, y: ev.clientY, over: dayUnder(ev) });
    };
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("keydown", onKey);
      setDrag(null);
    };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      const day = dragged.current ? dayUnder(ev) : null;
      stop();
      if (day) {
        if (day !== from) move(item, day);
      } else if (day === "" && from) {
        // Only its month is left; a month gone by would hide it
        const kept = monthOfDay(from);
        keep(setTalkDay(item.id, kept < thisMonth ? thisMonth : kept, item.time));
      }
    };
    const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && stop();
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("keydown", onKey);
  };
  /** The click that ends a drag opens nothing. */
  const open = (e: React.MouseEvent<HTMLElement>, next: Omit<Card, "box">) => {
    e.stopPropagation();
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    const cell = e.currentTarget.closest("[data-day]") ?? e.currentTarget;
    setCard({ ...next, box: cell.getBoundingClientRect() });
  };

  const go = (to: Month) => {
    setMonth(to);
    setWide(null);
  };

  return (
    <div className={styles.page}>
      <header className={page.top}>
        <button type="button" className={page.back} onClick={onBack} aria-label="뒤로" title="뒤로">
          <ChevronLeftIcon />
        </button>
        <h1 className={page.title}>캘린더</h1>
      </header>
      {failed && (
        <p className={styles.failed} role="alert">
          저장하지 못했어요. 다시 시도해 주세요.
        </p>
      )}

      <div className={styles.desk}>
        <section className={styles.block} aria-label={monthLabel(month)} data-month>
          <header className={styles.top}>
            <Menu
              large
              label={`${monthLabel(month)}, 다른 달로 이동`}
              className={styles.monthMenu}
              buttonClassName={styles.month}
              button={
                <>
                  {monthLabel(month)}
                  <ChevronDownIcon width={20} height={20} />
                </>
              }
            >
              <MonthPicker month={month} thisMonth={thisMonth} onPick={go} />
            </Menu>
            <div className={styles.steps}>
              <button type="button" onClick={() => go(shiftMonth(month, -1))} aria-label="이전 달">
                <ChevronLeftIcon width={18} height={18} />
              </button>
              <button type="button" onClick={() => go(shiftMonth(month, 1))} aria-label="다음 달">
                <ChevronRightIcon width={18} height={18} />
              </button>
              {month !== monthOfDay(today) && (
                <button type="button" onClick={() => go(monthOfDay(today))}>
                  이번 달로
                </button>
              )}
            </div>
            <Button
              variant="soft"
              className={styles.add}
              onClick={(e) => open(e, { day: monthOfDay(today) === month ? today : `${month}-01` })}
            >
              <PlusIcon width={16} height={16} />
              일정 추가
            </Button>
          </header>
          <div className={styles.weekdays} aria-hidden>
            {["일", "월", "화", "수", "목", "금", "토"].map((d) => (
              <span key={d}>{d}</span>
            ))}
          </div>
          <div className={styles.grid}>
            {weeks.flat().map((day) => {
              const items = days.get(day) ?? [];
              const all = wide === day || items.length <= SHOWN;
              return (
                <div
                  key={day}
                  data-day={day}
                  className={`${styles.cell} ${monthOfDay(day) === month ? "" : styles.other} ${day === today ? styles.today : ""} ${day < today ? styles.past : ""} ${
                    drag?.over === day ? styles.over : ""
                  } ${card?.day === day ? styles.picked : ""}`}
                  onClick={(e) => open(e, { day })}
                >
                  <button type="button" className={styles.date} aria-label={`${dayLabel(day)}, 일정 추가`}>
                    <span>{Number(day.slice(8)) === 1 ? `${Number(day.slice(5, 7))}월 1일` : Number(day.slice(8))}</span>
                    <PlusIcon width={16} height={16} />
                  </button>
                  <div className={`${styles.items} ${items.length === 1 ? styles.alone : ""} ${wide === day ? styles.scroll : ""}`}>
                    {(all ? items : [...items].sort((a, b) => Number(isTalk(b)) - Number(isTalk(a))).slice(0, SHOWN - 1)).map((i) => (
                      <button
                        key={i.id}
                        type="button"
                        className={`${styles.item} ${isTalk(i) ? styles.talk : ""} ${drag?.id === i.id ? styles.lifted : ""}`}
                        onPointerDown={(e) => press(e, i, day)}
                        onClick={(e) => open(e, { item: i, day })}
                        title={i.time ? `${i.name} ${i.time}` : i.name}
                      >
                        <Mark talk={isTalk(i)} />
                        <span>{i.name}</span>
                        {i.time && <small>{i.time}</small>}
                      </button>
                    ))}
                    {!all && (
                      <button
                        type="button"
                        className={styles.rest}
                        onClick={(e) => {
                          e.stopPropagation();
                          setWide(day);
                        }}
                      >
                        외 {items.length - SHOWN + 1}개
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <aside className={styles.side}>
          <section className={styles.block}>
            <header className={styles.nextTop}>
              <h2 className={styles.heading}>다음 발표</h2>
              {next && isDay(next.when) && (
                <b>
                  <DayStar lit={litBars(daysLeft(next.when, today))} />
                  {dDay(daysLeft(next.when, today))}
                </b>
              )}
            </header>
            {next && isDay(next.when) ? (
              <>
                <div className={styles.next}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {next.thumbnail && <img src={next.thumbnail} alt="" />}
                  <div>
                    <strong>{next.name}</strong>
                    <p className={styles.quiet}>
                      {dayLabel(next.when)}
                      {next.time && ` ${next.time}`}
                    </p>
                  </div>
                </div>
                {runs && (
                  <dl className={styles.facts}>
                    <div>
                      <dt>연습</dt>
                      <dd>{runs.length}번</dd>
                    </div>
                    {last && (
                      <div>
                        <dt>지난 연습</dt>
                        <dd>{formatClock(last.totalMs)}</dd>
                      </div>
                    )}
                    {!!next.targetSec && (
                      <div>
                        <dt>목표</dt>
                        <dd>{formatClock(next.targetSec * 1000)}</dd>
                      </div>
                    )}
                  </dl>
                )}
                <Button variant="primary" className={styles.go} onClick={() => onOpenDeck(next.id)}>
                  연습하러 가기
                </Button>
              </>
            ) : (
              <p className={styles.quiet}>발표하는 날짜를 누르고 발표를 골라 보세요.</p>
            )}
          </section>

          {coming.length > 0 && (
            <section className={styles.block}>
              <h2 className={styles.heading}>다가오는 일정</h2>
              <div className={styles.coming}>
                {coming.map((i) => (
                  <button
                    key={i.id}
                    type="button"
                    onClick={(e) => {
                      open(e, { item: i, day: i.day });
                      go(monthOfDay(i.day));
                    }}
                  >
                    <Mark talk={isTalk(i)} />
                    <span>{i.name}</span>
                    <small>{dDay(daysLeft(i.day, today))}</small>
                  </button>
                ))}
              </div>
            </section>
          )}

          {dayless.length > 0 && (
            <section className={`${styles.block} ${drag?.over === "" ? styles.takes : ""}`} data-undated>
              <h2 className={styles.heading}>날짜를 정하지 않은 발표</h2>
              <p className={styles.quiet}>끌어서 날짜에 놓아 보세요.</p>
              <div className={styles.dayless}>
                {dayless.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`${styles.item} ${styles.talk} ${drag?.id === p.id ? styles.lifted : ""}`}
                    onPointerDown={(e) => press(e, { id: p.id, name: p.name, time: p.time, deck: p }, null)}
                    onClick={(e) => open(e, { day: "", deck: p })}
                  >
                    <Mark talk />
                    <span>{p.name}</span>
                    <small>{Number(p.when!.slice(5))}월</small>
                  </button>
                ))}
              </div>
            </section>
          )}
        </aside>
      </div>

      {drag && (
        <span className={styles.ghost} style={{ left: drag.x, top: drag.y }} aria-hidden>
          <Mark talk={drag.talk} />
          <span>{drag.name}</span>
        </span>
      )}

      {card && (
        <ItemCard
          key={card.item?.id ?? card.deck?.id ?? card.day}
          card={card}
          today={today}
          projects={projects}
          onClose={() => setCard(null)}
          onOpenDeck={onOpenDeck}
          onNewDeck={onNewDeck}
          onKeep={(work, day) => {
            keep(work);
            setCard(null);
            if (day && monthOfDay(day) !== month) go(monthOfDay(day));
          }}
        />
      )}
    </div>
  );
}

/** The year on top, its twelve months below; a click on a month goes there and closes it. */
function MonthPicker({ month, thisMonth, onPick }: { month: Month; thisMonth: Month; onPick: (m: Month) => void }) {
  const [year, setYear] = useState(() => Number(month.slice(0, 4)));
  return (
    <div className={styles.picker}>
      {/* Another year keeps it open */}
      <div className={styles.year} onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={() => setYear(year - 1)} aria-label="이전 해">
          <ChevronLeftIcon width={18} height={18} />
        </button>
        <strong aria-live="polite">{year}년</strong>
        <button type="button" onClick={() => setYear(year + 1)} aria-label="다음 해">
          <ChevronRightIcon width={18} height={18} />
        </button>
      </div>
      <div className={styles.months}>
        {Array.from({ length: 12 }, (_, i) => {
          const m = monthOf(year, i);
          return (
            <button
              key={m}
              type="button"
              role="menuitemradio"
              aria-checked={m === month}
              className={m === thisMonth ? styles.now : ""}
              onClick={() => onPick(m)}
            >
              {i + 1}월
            </button>
          );
        })}
      </div>
    </div>
  );
}

const CARD_W = 320;
const GAP = 8;
/** Air under the card when its day is low in the window. */
const FOOT = 24;

function ItemCard({
  card,
  today,
  projects,
  onClose,
  onOpenDeck,
  onNewDeck,
  onKeep,
}: {
  card: Card;
  today: Day;
  projects: Project[];
  onClose: () => void;
  onOpenDeck: (id: string) => void;
  onNewDeck: (day: Day) => void;
  onKeep: (work: Promise<void>, day?: Day) => void;
}) {
  const known = card.item?.deck ?? card.deck;
  const [kind, setKind] = useState<"talk" | "event">(card.item && !known ? "event" : "talk");
  const [deckId, setDeckId] = useState(known?.id ?? "");
  const [name, setName] = useState(known ? "" : (card.item?.name ?? ""));
  const [day, setDay] = useState<string>(card.day);
  const [time, setTime] = useState(card.item?.time ?? "");
  const box = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    if (!box.current?.contains(back)) box.current?.focus(); // a name to type takes it itself
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      back?.focus?.();
    };
  }, [onClose]);

  const isNew = !card.item && !card.deck;
  const deck = projects.find((p) => p.id === deckId);
  /** Talks still without a day first, then the rest, last opened first. */
  const choices = [...projects].sort((a, b) => Number(isDay(a.when)) - Number(isDay(b.when)) || byRecent(a, b));
  const ready = isDay(day) && (kind === "talk" ? !!deck : name.trim() !== "");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    onKeep(
      kind === "talk"
        ? setTalkDay(deckId, day, time || undefined)
        : saveEvent({ id: card.item?.id, name: name.trim(), day, time: time || undefined }),
      day,
    );
  };

  // Level with its day, but never below the month: hanging out under it, it had to be scrolled to
  // (SEEUN, 2027-01-02). 발표 and 다른 일정 differ in height.
  useLayoutEffect(() => {
    const el = box.current;
    const month = document.querySelector("[data-month]")?.getBoundingClientRect().bottom ?? window.innerHeight;
    const foot = Math.min(month, window.innerHeight - FOOT);
    if (!el) return;
    el.style.top = `${Math.max(GAP, Math.min(card.box.top, foot - el.offsetHeight))}px`;
    el.dataset.foot = String(foot);
  }, [card.box, kind]);

  const right = card.box.right + GAP;
  const left = right + CARD_W + GAP <= window.innerWidth ? right : Math.max(GAP, card.box.left - CARD_W - GAP);

  return (
    <div className={styles.behind} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        ref={box}
        tabIndex={-1}
        className={styles.card}
        style={{ left, width: CARD_W }}
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? "일정 추가" : (known?.name ?? name)}
        onSubmit={submit}
      >
        <header className={styles.cardTop}>
          {isNew ? (
            <div className={styles.kinds} role="radiogroup" aria-label="무엇을 넣을까요">
              {(["talk", "event"] as const).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>
                  {k === "talk" ? "발표" : "다른 일정"}
                </button>
              ))}
            </div>
          ) : (
            <strong className={styles.left}>
              {kind === "event" ? "다른 일정" : isDay(card.day) ? dDay(daysLeft(card.day, today)) : "날짜 정하기"}
            </strong>
          )}
          <button type="button" className={styles.close} onClick={onClose} aria-label="닫기">
            <CloseIcon width={18} height={18} />
          </button>
        </header>

        {kind === "event" ? (
          <input
            key="name"
            className={styles.input}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 리허설, 자료 마감"
            aria-label="일정 이름"
            maxLength={60}
            autoFocus
          />
        ) : known ? (
          <div className={styles.deck}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {known.thumbnail ? <img src={known.thumbnail} alt="" /> : null}
            <strong>{known.name}</strong>
          </div>
        ) : (
          <>
            <div className={styles.decks} role="radiogroup" aria-label="발표 고르기">
              {choices.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="radio"
                  aria-checked={p.id === deckId}
                  onClick={() => setDeckId(p.id)}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.thumbnail ? <img src={p.thumbnail} alt="" /> : <FileIcon width={18} height={18} />}
                  <span>{p.name}</span>
                  {isDay(p.when) && <small>{`${Number(p.when.slice(5, 7))}.${Number(p.when.slice(8))}`}</small>}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={styles.upload}
              onClick={() => {
                onClose();
                onNewDeck(isDay(day) ? day : today);
              }}
            >
              <UploadIcon width={18} height={18} />
              <span>새 PDF 올리기</span>
            </button>
          </>
        )}

        <div className={styles.when}>
          <DayPicker value={day} onChange={setDay} label="날짜" short className={styles.pick} />
          <TimePicker value={time} onChange={setTime} className={styles.pick} />
        </div>

        <footer className={styles.actions}>
          {card.item && (
            <button
              type="button"
              className={styles.off}
              // Off the calendar only: the talk itself stays, with its month.
              onClick={() =>
                onKeep(known ? setTalkDay(known.id, monthOfDay(card.item!.day)) : deleteEvent(card.item!.id))
              }
            >
              {known ? "날짜 빼기" : "삭제"}
            </button>
          )}
          {known && (
            <Button variant="soft" onClick={() => onOpenDeck(known.id)}>
              발표 열기
            </Button>
          )}
          <Button variant="primary" type="submit" disabled={!ready}>
            {isNew ? "추가" : "저장"}
          </Button>
        </footer>
      </form>
    </div>
  );
}
