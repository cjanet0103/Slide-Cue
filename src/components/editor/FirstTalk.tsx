"use client";

import { useEffect, useRef, useState } from "react";
import { LoadingStar } from "@/components/brand/LoadingStar";
import { Logo, SYMBOL_PATH } from "@/components/brand/Logo";
import { ChevronDownIcon } from "@/components/ui/Icons";
import { db, type ProjectInfo } from "@/lib/db";
import {
  FIRST_KINDS,
  FIRST_MINUTES,
  firstTalkInfo,
  isA,
  listener,
  listeners,
  nextStep,
  NO_ANSWERS,
  preparing,
  type FirstTalkAnswers,
  type FirstTalkStep,
} from "@/lib/firstTalk";
import { openPdf, renderThumbnail } from "@/lib/pdf";
import { CriteriaField } from "./CriteriaField";
import { PdfDrop } from "./PdfDrop";
import styles from "./FirstTalk.module.css";

/** Google takes them away from the page: the answers wait here, criteria files in the criteria table. */
const KEPT = "slidecue.firstTalk";
const KEPT_FILES = "first-talk";
/** The line runs under the answer before the next question comes. */
const NEXT_MS = 750;
const POINT_MS = 460;
const COUNT = ["", "한", "두", "세", "네", "다섯", "여섯"];

function readKept(): FirstTalkAnswers {
  try {
    return { ...NO_ANSWERS, ...JSON.parse(sessionStorage.getItem(KEPT) ?? "{}") };
  } catch {
    return NO_ANSWERS;
  }
}

function forget() {
  try {
    sessionStorage.removeItem(KEPT);
  } catch {
    // Storage blocked: nothing was kept either.
  }
  db.criteria.delete(KEPT_FILES).catch(() => {});
}

interface Props {
  /** True when their own PDF needs a login first. */
  needsLogin: () => Promise<boolean>;
  onLogin: () => void;
  onCreate: (info: ProjectInfo, file: File, pageCount: number, thumbnail?: string) => Promise<string>;
  onOpen: (projectId: string) => void;
  onSkip: () => void;
}

/**
 * Before someone's very first talk (SEEUN, 2027-01-01; not in the PRD yet): a few sentences to finish
 * instead of the whole 새 발표 form, then the PDF, and why it was asked while that is opened.
 */
export function FirstTalk({ needsLogin, onLogin, onCreate, onOpen, onSkip }: Props) {
  const [answers, setAnswers] = useState(readKept);
  const [step, setStep] = useState<FirstTalkStep>(() => nextStep(readKept()));
  /** What is being typed in the blank; null = choosing. */
  const [typed, setTyped] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [login, setLogin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<{ projectId?: string } | null>(null);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    db.criteria.get(KEPT_FILES).then((kept) => kept && setFiles(kept.files), () => {});
  }, []);
  useEffect(() => {
    if (step !== "pdf") return;
    let gone = false;
    // Known before they press, so the file window never opens in vain.
    void needsLogin().then((ask) => !gone && setLogin(ask));
    return () => {
      gone = true;
    };
  }, [step, needsLogin]);

  const go = (to: FirstTalkStep) => {
    window.clearTimeout(timer.current);
    setTyped(null);
    setStep(to);
  };
  const take = (change: Partial<FirstTalkAnswers>, to?: FirstTalkStep) => {
    window.clearTimeout(timer.current);
    const next = { ...answers, ...change };
    setAnswers(next);
    setTyped(null);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    timer.current = window.setTimeout(() => setStep(to ?? nextStep(next)), calm ? 0 : NEXT_MS);
  };

  const leaveForLogin = async () => {
    try {
      sessionStorage.setItem(KEPT, JSON.stringify(answers));
      if (answers.hasCriteria && files.length) await db.criteria.put({ projectId: KEPT_FILES, files });
    } catch {
      // Not kept: they are asked again.
    }
    onLogin();
  };

  const pick = async (file: File) => {
    if (login) return void leaveForLogin();
    setError(null);
    setOpening({});
    let doc;
    try {
      doc = await openPdf(file);
      if (doc.numPages < 1) throw new Error("empty");
    } catch {
      setOpening(null);
      setError("PDF를 열 수 없어요. 한 장 이상인 PDF 파일을 다시 선택해 주세요.");
      return;
    }
    try {
      const projectId = await onCreate(firstTalkInfo(answers, file.name, files), file, doc.numPages, await renderThumbnail(doc));
      forget();
      setOpening({ projectId });
    } catch {
      setOpening(null);
      setError("저장하지 못했어요. 브라우저 저장 공간을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      void doc.destroy();
    }
  };

  const own = !!answers.hasCriteria && (files.length > 0 || answers.criteriaText.trim() !== "");
  const kindLabel = answers.kind === "other" ? answers.other : FIRST_KINDS.find((k) => k.kind === answers.kind)?.label;
  const interview = answers.kind === "interview";
  const reached = nextStep(answers);

  /** Only the sentence being answered is black, as in the script (SEEUN). The audience is filled in
   *  beforehand, so it stays black until the question after it is answered too. */
  const say = (...at: FirstTalkStep[]) => `${styles.say} ${at.includes(step) ? "" : styles.past}`;

  const valid =
    typed !== null && (step === "minutes" ? Number(typed) > 0 && Number(typed) <= 180 : typed.trim() !== "");
  const takeTyped = () => {
    if (typed === null || !valid) return;
    if (step === "kind") take({ kind: "other", other: typed.trim() });
    else if (step === "minutes") take({ minutes: Number(typed) });
    else take({ audience: typed.trim() });
  };

  const blank = (at: FirstTalkStep, value: string | undefined, empty: string, name: string, example = "", unit = "") =>
    step === at && typed !== null ? (
      <span className={`${styles.blank} ${styles.typing}`}>
        {/* The words themselves give the field its width */}
        <span className={styles.own}>
          <span aria-hidden="true">{typed || example}</span>
          <input
            autoFocus
            value={typed}
            placeholder={example}
            maxLength={unit ? 3 : 16}
            inputMode={unit ? "numeric" : undefined}
            aria-label={name}
            onChange={(e) => setTyped(unit ? e.target.value.replace(/\D/g, "") : e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") takeTyped();
              if (e.key === "Escape") setTyped(null);
            }}
          />
        </span>
        {unit}
      </span>
    ) : (
      <button
        key={value ?? ""}
        type="button"
        className={`${styles.blank} ${value ? styles.full : ""} ${step === at ? styles.now : ""}`}
        aria-label={value ? `${name}: ${value}, 바꾸기` : name}
        disabled={!value}
        onClick={() => go(at)}
      >
        {value ?? empty}
        <Line />
        {at === "audience" && <ChevronDownIcon className={styles.chevron} width={18} height={18} strokeWidth={2} />}
      </button>
    );

  const later = (
    <button
      type="button"
      className={styles.later}
      onClick={(e) => {
        if (e.detail > 1) return; // the second half of a double click on 다음, which stood here
        forget();
        onSkip();
      }}
    >
      나중에 할게요
    </button>
  );

  return (
    <div
      data-app
      className={styles.screen}
      // A file let go beside the zone must not open in place of the app.
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => e.preventDefault()}
    >
      <header className={styles.logo}>
        <Logo height={20} />
      </header>
      {opening ? (
        <Preparing
          answers={answers}
          own={own}
          projectId={opening.projectId}
          onOpen={onOpen}
        />
      ) : (
        <main className={styles.main}>
          <h1 className="visually-hidden">첫 발표 준비하기</h1>
          <p className={say("kind")}>
            저는 {blank("kind", kindLabel, "어떤", "발표 종류", "예: 졸업 작품")}
            <span className={interview && typed === null ? styles.close : ""}>{interview ? "을 준비하고 있어요" : "발표를 준비하고 있어요"}</span>
          </p>
          {(reached !== "kind" && (step !== "kind" || answers.minutes !== null)) && (
            <p className={say("minutes")}>
              발표 시간은 {blank("minutes", answers.minutes ? `${answers.minutes}분` : undefined, "몇 분", "발표 시간(분)", "12", "분")}
              <span className={styles.close}>이에요</span>
            </p>
          )}
          {answers.minutes !== null && (answers.hasCriteria !== null || step !== "minutes") && (
            <>
              <p className={say("audience", "criteria")}>
                청중은 {blank("audience", listener(answers), "", "청중", "예: 학과 선배")}
                <span className={styles.close}>{isA(step === "audience" && typed ? typed : listener(answers))}</span>
              </p>
              <p className={say("criteria", "criteriaFile")}>
                심사 기준은{" "}
                {blank("criteria", answers.hasCriteria === null ? undefined : answers.hasCriteria ? "있어요" : "없어요", "있나요?", "심사 기준")}
              </p>
            </>
          )}

          <div key={`${step}${typed === null}`} className={styles.below}>
            {typed !== null ? (
              <>
                <button type="button" className={styles.go} disabled={!valid} onClick={takeTyped}>
                  다음
                </button>
                <button type="button" className={styles.later} onClick={() => setTyped(null)}>
                  고르기로 돌아가기
                </button>
              </>
            ) : step === "criteriaFile" ? (
              <div className={styles.upload}>
                <CriteriaField
                  asZone
                  files={files}
                  onFiles={setFiles}
                  text={answers.criteriaText}
                  onText={(criteriaText) => setAnswers({ ...answers, criteriaText })}
                />
                {own && (
                  <button type="button" className={styles.go} onClick={() => go("pdf")}>
                    다음
                  </button>
                )}
              </div>
            ) : step === "pdf" ? (
              <div className={styles.upload}>
                <div
                  onClickCapture={(e) => {
                    if (!login) return;
                    e.stopPropagation();
                    void leaveForLogin();
                  }}
                >
                  <PdfDrop pick={null} busy={false} onFile={(f) => void pick(f)} />
                </div>
                {error && (
                  <p className={styles.error} role="alert">
                    {error}
                  </p>
                )}
                {later}
              </div>
            ) : (
              <>
                <div className={styles.chips}>
                  {step === "kind" &&
                    FIRST_KINDS.map(({ kind, label }) =>
                      kind === "other"
                        ? <Chip key={kind} label={label} on={answers.kind === kind} onClick={() => setTyped(answers.other)} />
                        : <Chip key={kind} label={label} on={answers.kind === kind} onClick={() => take({ kind })} />,
                    )}
                  {step === "minutes" && FIRST_MINUTES.map((m) => <Chip key={m} label={`${m}분`} on={answers.minutes === m} onClick={() => take({ minutes: m })} />)}
                  {step === "audience" &&
                    listeners(answers.kind).map((who) => <Chip key={who} label={who} on={listener(answers) === who} onClick={() => take({ audience: who })} />)}
                  {(step === "minutes" || step === "audience") && <Chip label="직접 입력" on={false} onClick={() => setTyped("")} />}
                  {step === "criteria" && (
                    <>
                      <Chip label="있어요" on={answers.hasCriteria === true} onClick={() => take({ hasCriteria: true }, "criteriaFile")} />
                      <Chip label="없어요" on={answers.hasCriteria === false} onClick={() => take({ hasCriteria: false })} />
                    </>
                  )}
                </div>
                {later}
              </>
            )}
          </div>
        </main>
      )}
    </div>
  );
}

function Chip({ label, on, onClick }: { label: string; on: boolean; onClick: () => void }) {
  return (
    <button type="button" className={styles.chip} aria-pressed={on} onClick={onClick}>
      {label}
    </button>
  );
}

/** The app's own line, with the star at its head */
function Line() {
  return (
    <>
      <u className={styles.line} />
      <svg className={styles.star} viewBox="-18 -18 36 36" aria-hidden="true">
        <path d={SYMBOL_PATH} />
      </svg>
    </>
  );
}

function Preparing({ answers, own, projectId, onOpen }: { answers: FirstTalkAnswers; own: boolean; projectId?: string; onOpen: (id: string) => void }) {
  const { by, points } = preparing(answers, own);
  const [read, setRead] = useState(0);
  // One after the other, slowly enough to be read; then the PDF is waited for.
  useEffect(() => {
    const timer = window.setTimeout(() => setRead(read + 1), read === 0 ? 700 : POINT_MS);
    if (read > points.length) window.clearTimeout(timer);
    return () => window.clearTimeout(timer);
  }, [read, points.length]);
  const done = read > points.length && projectId !== undefined;

  return (
    <main className={`${styles.main} ${styles.preparing}`}>
      <LoadingStar size={44} still={done} className={styles.wait} />
      <div key={String(done)} className={styles.told} role="status">
        <h1>{done ? `${listener(answers)}의 눈으로 대본을 볼게요` : `${by}에 맞춰 준비하고 있어요`}</h1>
        <p>
          {done
            ? `AI 피드백이 ${own ? "올려 주신 기준으로" : `이 ${COUNT[points.length]} 가지를 기준으로`} 대본을 봐요. 연습은 ${answers.minutes}분에 맞춰 재요.`
            : "발표마다 듣는 사람이 중요하게 보는 것이 달라요."}
        </p>
      </div>
      <ul className={styles.points}>
        {points.map((point, i) => (
          <li key={point} className={`${styles.blank} ${i < read ? styles.full : ""} ${i === read - 1 && !done ? styles.now : ""}`}>
            {point}
            <Line />
          </li>
        ))}
      </ul>
      <div className={styles.foot}>
        {done && (
          <button type="button" className={styles.go} onClick={() => onOpen(projectId)}>
            대본 넣으러 가기
          </button>
        )}
      </div>
    </main>
  );
}
