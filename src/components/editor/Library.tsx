"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  CONTEXT_KINDS,
  contextLabel,
  createFolder,
  db,
  deleteFolder,
  deleteProject,
  moveToFolder,
  renameFolder,
  updateProjectInfo,
  type ContextKind,
  type Folder,
  type Project,
} from "@/lib/db";
import { cardDate, nameMatches } from "@/lib/library";
import { SAMPLE_ID } from "@/lib/sample";
import { openPdf, renderThumbnail } from "@/lib/pdf";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
  FolderPlusIcon,
  PencilIcon,
  PlusIcon,
  CloseIcon,
  SearchIcon,
  TrashIcon,
} from "@/components/ui/Icons";
import { Menu, MenuItem } from "@/components/ui/Menu";
import { unsupportedReason } from "@/lib/speech";
import { CopyAddressButton } from "./CopyAddressButton";
import { FolderDialog } from "./FolderDialog";
import { NewMenu } from "./NewMenu";
import { ProjectInfoDialog } from "./ProjectInfoDialog";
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

/** A folder in the key colour that fills the whole 16:10 tile, with a sheet of paper showing between its back and front. */
function FolderArt() {
  return (
    <svg viewBox="0 0 480 300" className={styles.folderArt} aria-hidden="true">
      <path
        fill="url(#folder-back)"
        d="M0 30A30 30 0 0 1 30 0H121C147 0 150 32 176 32H450A30 30 0 0 1 480 62V82H0Z"
      />
      <rect className={styles.folderPaper} x="19" y="53" width="442" height="60" rx="12" />
      <rect fill="url(#folder-edge)" x="19" y="61" width="442" height="9" />
      <path
        fill="url(#folder-front)"
        d="M0 80A10 10 0 0 1 10 70H470A10 10 0 0 1 480 80V270A30 30 0 0 1 450 300H30A30 30 0 0 1 0 270Z"
      />
    </svg>
  );
}

/** The folder's colours, defined once and shared by every folder on the page. */
function FolderColors() {
  const down = { x1: 0, y1: 0, x2: 0, y2: 1 };
  return (
    <svg width="0" height="0" className={styles.folderColors} aria-hidden="true">
      <linearGradient id="folder-back" {...down}>
        <stop offset="0" stopColor="var(--folder-back-top)" />
        <stop offset="0.95" stopColor="var(--folder-back-bottom)" />
      </linearGradient>
      <linearGradient id="folder-front" {...down}>
        <stop offset="0" stopColor="var(--folder-front-top)" />
        <stop offset="1" stopColor="var(--folder-front-bottom)" />
      </linearGradient>
      <linearGradient id="folder-edge" {...down}>
        <stop offset="0" stopColor="var(--folder-front-top)" stopOpacity="0" />
        <stop offset="1" stopColor="var(--folder-front-top)" stopOpacity="0.35" />
      </linearGradient>
    </svg>
  );
}

type Dialog =
  | { type: "info" | "deleteDeck" | "newFolderFor"; deck: Project }
  | { type: "renameFolder" | "deleteFolder"; folder: Folder };

interface Props {
  /** Every deck, last opened first. */
  projects: Project[];
  folders: Folder[];
  /** The folder being looked at; missing = 내 발표 itself. */
  folder?: Folder;
  onNewDeck: () => void;
  onNewFolder: () => void;
  onOpen: (id: string) => void;
  /** undefined = back to 내 발표. */
  onOpenFolder: (id: string | undefined) => void;
}

export function Library({ projects, folders, folder, onNewDeck, onNewFolder, onOpen, onOpenFolder }: Props) {
  const dismissed = useSyncExternalStore(subscribe, () => readDismissed(NOTICE_KEY), () => true);
  // Computers with another browser only: on an iPad, Chrome runs on Safari's engine and changes nothing.
  const suggestChrome = useSyncExternalStore(
    subscribe,
    () => unsupportedReason(navigator) === "other-browser" && !readDismissed(CHROME_NOTICE_KEY),
    () => false,
  );

  const [query, setQuery] = useState("");
  const [pickedKind, setPickedKind] = useState<ContextKind | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [failed, setFailed] = useState(false);

  const hasOwn = projects.some((p) => p.id !== SAMPLE_ID);
  const searching = query.trim() !== "";
  const scope = folder ? projects.filter((p) => p.folderId === folder.id) : projects;
  const kinds = CONTEXT_KINDS.filter(({ kind }) => scope.some((p) => p.context?.kind === kind));
  const showKinds = !searching && kinds.length > 1;
  // The last deck of that kind may just have been deleted or changed.
  const kind = showKinds && kinds.some((k) => k.kind === pickedKind) ? pickedKind : null;

  // Search and the kind buttons look inside folders too; otherwise a folder's decks show only in it.
  const decks = searching
    ? projects.filter((p) => nameMatches(p.name, query))
    : kind
      ? scope.filter((p) => p.context?.kind === kind)
      : folder
        ? scope
        : projects.filter((p) => !folders.some((f) => f.id === p.folderId));
  const shownFolders = searching ? folders.filter((f) => nameMatches(f.name, query)) : folder || kind ? [] : folders;

  const run = async (action: Promise<unknown>) => {
    setFailed(false);
    try {
      await action;
    } catch {
      setFailed(true);
    }
    setDialog(null);
  };

  const plus = (
    <>
      <PlusIcon width={28} height={28} />
      <span>새로 만들기</span>
    </>
  );

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        {folder ? (
          <h1 className={styles.heading}>
            <button type="button" className={styles.crumb} onClick={() => onOpenFolder(undefined)}>
              내 발표
            </button>
            <ChevronRightIcon width={16} height={16} />
            <span className={styles.headingName}>{folder.name}</span>
          </h1>
        ) : (
          <h1 className={styles.heading}>내 발표</h1>
        )}
        {(hasOwn || folders.length > 0) && (
          <label className={styles.search}>
            <SearchIcon width={17} height={17} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="발표 이름 검색"
              aria-label="발표 이름 검색"
            />
            {query && (
              // Keep the focus in the field.
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setQuery("")} aria-label="검색어 지우기">
                <CloseIcon width={17} height={17} />
              </button>
            )}
          </label>
        )}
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
        {hasOwn && !dismissed && !suggestChrome && (
          <div className={styles.notice} role="note">
            <p>
              발표 자료와 대본은 <strong>이 브라우저에만</strong> 저장돼요. 사이트 데이터를 지우면 함께 삭제돼요.
            </p>
            <Button variant="ghost" onClick={() => dismiss(NOTICE_KEY)}>
              확인
            </Button>
          </div>
        )}
        {failed && (
          <p className={styles.failed} role="alert">
            바꾸지 못했어요. 다시 시도해 주세요.
          </p>
        )}

        {showKinds && (
          <div className={styles.kinds} role="group" aria-label="발표 상황별로 보기">
            {[{ kind: null, label: "전체" }, ...kinds].map((k) => (
              <button
                key={k.label}
                type="button"
                className={`${styles.kind} ${kind === k.kind ? styles.kindActive : ""}`}
                aria-pressed={kind === k.kind}
                onClick={() => setPickedKind(k.kind)}
              >
                {k.label}
              </button>
            ))}
          </div>
        )}

        <FolderColors />
        <ul className={styles.grid} aria-label="폴더와 발표">
          {!searching && (
            <li>
              {folder ? (
                // No folders inside a folder, so there is nothing to choose.
                <button type="button" className={styles.newCard} onClick={onNewDeck}>
                  {plus}
                </button>
              ) : (
                <NewMenu className={styles.newWrap} buttonClassName={styles.newCard} button={plus} onNewDeck={onNewDeck} onNewFolder={onNewFolder} />
              )}
            </li>
          )}
          {shownFolders.map((f) => (
            <li key={f.id} className={styles.deck}>
              <button type="button" className={styles.card} onClick={() => onOpenFolder(f.id)}>
                <span className={`${styles.cover} ${styles.folder}`}>
                  <FolderArt />
                </span>
                <span className={styles.cardName}>{f.name}</span>
                <span className={styles.cardMeta}>
                  <span className={styles.folderBadge}>폴더</span> {cardDate(f.createdAt)}
                </span>
              </button>
              <Menu label={`${f.name} 폴더 메뉴`} className={styles.cardMenu}>
                <MenuItem
                  icon={<PencilIcon width={16} height={16} />}
                  onClick={() => setDialog({ type: "renameFolder", folder: f })}
                >
                  이름 바꾸기
                </MenuItem>
                <MenuItem
                  icon={<TrashIcon width={16} height={16} />}
                  onClick={() => setDialog({ type: "deleteFolder", folder: f })}
                >
                  삭제
                </MenuItem>
              </Menu>
            </li>
          ))}
          {decks.map((p) => (
            <li key={p.id} className={styles.deck}>
              <button type="button" className={styles.card} onClick={() => onOpen(p.id)}>
                <Cover project={p} />
                <span className={styles.cardName}>{p.name}</span>
                <span className={styles.cardMeta}>
                  {/* green = the presentation's situation only (every deck is a PDF, so no file type here) */}
                  {p.context && (
                    <>
                      <span className={styles.badge}>
                        {(p.context.kind === "other" && p.context.name) || contextLabel(p.context.kind)}
                      </span>{" "}
                    </>
                  )}
                  {cardDate(p.createdAt)}
                </span>
              </button>
              <Menu label={`${p.name} 메뉴`} className={styles.cardMenu}>
                <DeckMenu
                  deck={p}
                  folders={folders}
                  onEdit={() => setDialog({ type: "info", deck: p })}
                  onMove={(id) => void run(moveToFolder(p.id, id))}
                  onNewFolder={() => setDialog({ type: "newFolderFor", deck: p })}
                  onDelete={() => setDialog({ type: "deleteDeck", deck: p })}
                />
              </Menu>
            </li>
          ))}
        </ul>

        {searching && decks.length === 0 && shownFolders.length === 0 && (
          <p className={styles.noResult} role="status">
            <SearchIcon width={28} height={28} />‘{query.trim()}’ 검색 결과가 없어요
          </p>
        )}
        {!hasOwn && !searching && (
          <p className={styles.hint}>
            발표 PDF를 올려 시작해 주세요. PowerPoint 파일은 PDF로 저장한 뒤 올릴 수 있어요.
          </p>
        )}
      </div>

      {dialog?.type === "info" && (
        <ProjectInfoDialog
          project={dialog.deck}
          onClose={() => setDialog(null)}
          onSubmit={async (info) => {
            await updateProjectInfo(dialog.deck.id, info);
            setDialog(null);
          }}
        />
      )}
      {dialog?.type === "newFolderFor" && (
        <FolderDialog
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            await moveToFolder(dialog.deck.id, (await createFolder(name)).id);
            setDialog(null);
          }}
        />
      )}
      {dialog?.type === "renameFolder" && (
        <FolderDialog
          initialName={dialog.folder.name}
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            await renameFolder(dialog.folder.id, name);
            setDialog(null);
          }}
        />
      )}
      {dialog?.type === "deleteDeck" && (
        <ConfirmDialog
          title="발표를 삭제하시겠어요?"
          confirmLabel="삭제하기"
          danger
          onConfirm={() => void run(deleteProject(dialog.deck.id))}
          onCancel={() => setDialog(null)}
        >
          <p>
            <strong>{dialog.deck.name}</strong>의 대본과 연습 기록도 함께 사라져요. 되돌릴 수 없어요.
          </p>
        </ConfirmDialog>
      )}
      {dialog?.type === "deleteFolder" && (
        <ConfirmDialog
          title="폴더를 삭제하시겠어요?"
          confirmLabel="삭제하기"
          danger
          onConfirm={() => void run(deleteFolder(dialog.folder.id))}
          onCancel={() => setDialog(null)}
        >
          <p>
            <strong>{dialog.folder.name}</strong> 폴더만 지워져요. 안에 있는 발표는 내 발표로 나와요.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}

/** What a deck's ⋮ holds. 폴더로 옮기기 swaps the list for the folders. */
function DeckMenu({
  deck,
  folders,
  onEdit,
  onMove,
  onNewFolder,
  onDelete,
}: {
  deck: Project;
  folders: Folder[];
  onEdit: () => void;
  onMove: (folderId: string | undefined) => void;
  onNewFolder: () => void;
  onDelete: () => void;
}) {
  const [moving, setMoving] = useState(false);
  const icon = { width: 16, height: 16 };

  if (moving) {
    const inFolder = folders.some((f) => f.id === deck.folderId);
    return (
      <>
        {inFolder && (
          <MenuItem icon={<FileIcon {...icon} />} onClick={() => onMove(undefined)}>
            폴더에서 꺼내기
          </MenuItem>
        )}
        {folders
          .filter((f) => f.id !== deck.folderId)
          .map((f) => (
            <MenuItem key={f.id} icon={<FolderIcon {...icon} />} onClick={() => onMove(f.id)}>
              {f.name}
            </MenuItem>
          ))}
        <MenuItem icon={<FolderPlusIcon {...icon} />} onClick={onNewFolder}>
          새 폴더
        </MenuItem>
      </>
    );
  }
  return (
    <>
      <MenuItem icon={<PencilIcon {...icon} />} onClick={onEdit}>
        정보 수정
      </MenuItem>
      <MenuItem
        icon={<FolderIcon {...icon} />}
        onClick={(e) => {
          e.stopPropagation(); // keep the menu open for the folder list
          setMoving(true);
        }}
      >
        폴더로 옮기기
      </MenuItem>
      <MenuItem icon={<TrashIcon {...icon} />} onClick={onDelete}>
        삭제
      </MenuItem>
    </>
  );
}
