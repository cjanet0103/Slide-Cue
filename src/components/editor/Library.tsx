"use client";

import { useEffect, useSyncExternalStore } from "react";
import { contextLabel, db, type Project } from "@/lib/db";
import { openPdf, renderThumbnail } from "@/lib/pdf";
import { Button, buttonClass } from "@/components/ui/Button";
import { FileIcon, PlusIcon } from "@/components/ui/Icons";
import { unsupportedReason } from "@/lib/speech";
import { CopyAddressButton } from "./CopyAddressButton";
import styles from "./Library.module.css";

const NOTICE_KEY = "slidecue.storageNoticeDismissed";
const CHROME_NOTICE_KEY = "slidecue.chromeNoticeDismissed";
const listeners = new Set<() => void>();

function readDismissed(key: string): boolean {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function dismiss(key: string) {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // Storage blocked: the notice shows again next time.
  }
  listeners.forEach((cb) => cb());
}

const dateFmt = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit" });
const formatDate = (t: number) => dateFmt.format(t).replace(/\.\s?/g, "-").replace(/-$/, "");

/**
 * Project cover = the PDF's first slide. Projects saved without one (older
 * uploads, or a failed render) get it generated once from the stored PDF.
 */
function Cover({ project }: { project: Project }) {
  const { id, thumbnail } = project;

  useEffect(() => {
    if (thumbnail) return;
    let cancelled = false;
    (async () => {
      const file = await db.pdfs.get(id);
      if (!file || cancelled) return;
      const doc = await openPdf(file.blob);
      try {
        const cover = await renderThumbnail(doc);
        if (cover && !cancelled) await db.projects.update(id, { thumbnail: cover });
      } finally {
        await doc.destroy();
      }
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, thumbnail]);

  return (
    <span className={styles.cover}>
      {thumbnail ? (
        // eslint-disable-next-line @next/next/no-img-element -- local data URL, not optimizable
        <img src={thumbnail} alt="" />
      ) : (
        <FileIcon width={32} height={32} />
      )}
    </span>
  );
}

interface Props {
  projects: Project[];
  onNew: () => void;
  onOpen: (id: string) => void;
}

export function Library({ projects, onNew, onOpen }: Props) {
  const dismissed = useSyncExternalStore(subscribe, () => readDismissed(NOTICE_KEY), () => true);
  // Computers with another browser only: on an iPad, Chrome runs on Safari's engine and changes nothing.
  const suggestChrome = useSyncExternalStore(
    subscribe,
    () => unsupportedReason(navigator) === "other-browser" && !readDismissed(CHROME_NOTICE_KEY),
    () => false,
  );

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <h1 className={styles.heading}>내 발표</h1>
      </header>

      <div className={styles.body}>
        {suggestChrome && (
          <div className={styles.notice} role="note">
            <p>
              SlideCue는 <strong>Chrome 브라우저</strong>에 최적화되어 있어요. 주소를 복사해 Chrome에 붙여 넣어 주세요.
            </p>
            <CopyAddressButton className={buttonClass("utility")} />
            <Button variant="ghost" onClick={() => dismiss(CHROME_NOTICE_KEY)}>
              닫기
            </Button>
          </div>
        )}
        {/* One notice at a time */}
        {projects.length > 0 && !dismissed && !suggestChrome && (
          <div className={styles.notice} role="note">
            <p>
              발표 자료와 대본은 <strong>이 브라우저에만</strong> 저장돼요. 사이트 데이터를 지우면 함께 삭제돼요.
            </p>
            <Button variant="ghost" onClick={() => dismiss(NOTICE_KEY)}>
              확인
            </Button>
          </div>
        )}

        <ul className={styles.grid}>
          <li>
            <button type="button" className={styles.newCard} onClick={onNew}>
              <PlusIcon width={28} height={28} />
              <span>새로 만들기</span>
            </button>
          </li>
          {projects.map((p) => (
            <li key={p.id}>
              <button type="button" className={styles.card} onClick={() => onOpen(p.id)}>
                <Cover project={p} />
                <span className={styles.cardName}>{p.name}</span>
                <span className={styles.cardMeta}>
                  {/* green = the presentation's situation only (every deck is a PDF, so no file type here) */}
                  {p.context && (
                    <>
                      <span className={styles.badge}>{contextLabel(p.context.kind)}</span>{" "}
                    </>
                  )}
                  {p.context?.name ? `${p.context.name} · ` : ""}
                  {p.pageCount}장 · {formatDate(p.updatedAt)}
                </span>
              </button>
            </li>
          ))}
        </ul>

        {projects.length === 0 && (
          <p className={styles.hint}>
            발표 PDF를 올려 시작해 주세요. PowerPoint 파일은 PDF로 저장한 뒤 올릴 수 있어요.
          </p>
        )}
      </div>
    </div>
  );
}
