"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import {
  CONTEXT_KINDS,
  contextLabel,
  createFolder,
  db,
  deleteFolder,
  deleteItems,
  deleteProject,
  moveDecks,
  moveToFolder,
  renameFolder,
  setStarred,
  updateProjectInfo,
  type ContextKind,
  type Folder,
  type Project,
} from "@/lib/db";
import { cardDate, nameMatches, readSort, sortItems, writeSort, type Sort, type SortKey } from "@/lib/library";
import { useViewPref, writeView } from "@/lib/prefs";
import { SAMPLE_ID } from "@/lib/sample";
import { openPdf, renderThumbnail } from "@/lib/pdf";
import { Button, buttonClass } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  BellIcon,
  CheckIcon,
  ChevronRightIcon,
  FileIcon,
  FolderIcon,
  FolderPlusIcon,
  GridIcon,
  LargeGridIcon,
  ListIcon,
  PencilIcon,
  StarIcon,
  PlusIcon,
  CloseIcon,
  SearchIcon,
  SelectAllIcon,
  SelectIcon,
  SortIcon,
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
const SORT_KEY = "slidecue.librarySort";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "recent", label: "최근 연 순" },
  { key: "name", label: "이름 순" },
  { key: "created", label: "올린 날짜 순" },
];

export const VIEWS = [
  { view: "normal", label: "보통 격자", Icon: GridIcon },
  { view: "large", label: "큰 격자", Icon: LargeGridIcon },
  { view: "list", label: "목록", Icon: ListIcon },
] as const;

const listeners = new Set<() => void>();

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

const readDismissed = (key: string) => readStored(key) === "1";

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function store(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage blocked: a notice shows again next time, and the list keeps its usual order.
  }
  listeners.forEach((cb) => cb());
}

const dismiss = (key: string) => store(key, "1");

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

/** A paper file folder that fills the whole 16:10 tile: a tab at the top right, and the sheet inside showing where the front is cut away. */
function FolderArt() {
  return (
    <svg viewBox="0 0 480 300" className={styles.folderArt} aria-hidden="true">
      <path
        className={styles.folderBack}
        d="M0 36L9 22Q12 17 18 17H299C312 17 310 0 323 0H453Q460 0 464 6L473 19Q480 24 480 32V90H0Z"
      />
      <path className={styles.folderPaper} d="M300 32H472Q477 32 477 37V100H300Z" />
      <path
        className={styles.folderFront}
        d="M0 46L9 32Q12 27 18 27H299C312 27 310 47 323 47H453Q460 47 464 53L473 66Q480 71 480 79V292Q480 300 472 300H8Q0 300 0 292Z"
      />
    </svg>
  );
}

type Dialog =
  | { type: "info" | "deleteDeck" | "newFolderFor"; deck: Project }
  | { type: "deletePicked" | "newFolderForPicked" }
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

  const sort = readSort(useSyncExternalStore(subscribe, () => readStored(SORT_KEY), () => null));
  const view = useViewPref();
  const { Icon: ViewIcon } = VIEWS.find((v) => v.view === view) ?? VIEWS[0];

  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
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
  const foundDecks = searching
    ? projects.filter((p) => nameMatches(p.name, query))
    : kind
      ? scope.filter((p) => p.context?.kind === kind)
      : folder
        ? scope
        : projects.filter((p) => !folders.some((f) => f.id === p.folderId));
  const foundFolders = searching ? folders.filter((f) => nameMatches(f.name, query)) : folder || kind ? [] : folders;
  const decks = sortItems(foundDecks, sort);
  const shownFolders = sortItems(foundFolders, sort);

  // Only what is on the screen counts as picked, so nothing out of sight is ever deleted.
  const pickedDecks = decks.filter((p) => picked.has(p.id));
  const pickedFolders = shownFolders.filter((f) => picked.has(f.id));
  const pickedCount = pickedDecks.length + pickedFolders.length;
  const allPicked = pickedCount > 0 && pickedCount === decks.length + shownFolders.length;
  const deckIds = pickedDecks.map((p) => p.id);

  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  const cardProps = (id: string, open: () => void) => ({
    type: "button" as const,
    className: `${styles.card} ${selecting && picked.has(id) ? styles.picked : ""}`,
    "aria-pressed": selecting ? picked.has(id) : undefined,
    onClick: () => (selecting ? toggle(id) : open()),
  });
  const mark = selecting && (
    <span className={styles.mark}>
      <CheckIcon width={16} height={16} strokeWidth={2.4} />
    </span>
  );

  const run = async (action: Promise<unknown>) => {
    setFailed(false);
    try {
      await action;
      stopSelecting();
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
          <div className={styles.tools}>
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
            <button
              type="button"
              className={styles.tool}
              aria-label="선택"
              title="선택"
              aria-pressed={selecting}
              onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
            >
              <SelectIcon width={22} height={22} />
            </button>
            <Menu label="정렬" buttonClassName={styles.tool} button={<SortIcon width={22} height={22} />}>
              <SortMenu sort={sort} onChange={(s) => store(SORT_KEY, writeSort(s))} />
            </Menu>
            <Menu label="보기 방식" buttonClassName={styles.tool} button={<ViewIcon width={22} height={22} />}>
              {VIEWS.map((v) => (
                <MenuItem
                  key={v.view}
                  icon={<v.Icon width={16} height={16} />}
                  checked={v.view === view}
                  onClick={() => writeView(v.view)}
                >
                  {v.label}
                </MenuItem>
              ))}
            </Menu>
          </div>
        )}
      </header>

      <div className={styles.body}>
        {suggestChrome && (
          <div className={styles.notice} role="note">
            <BellIcon className={styles.noticeIcon} />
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
            <BellIcon className={styles.noticeIcon} />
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

        <ul className={`${styles.grid} ${view === "normal" ? "" : styles[view]}`} aria-label="폴더와 발표">
          {!searching && (
            <li>
              {folder || selecting ? (
                // No folders inside a folder, so there is nothing to choose.
                <button type="button" className={styles.newCard} onClick={onNewDeck} disabled={selecting}>
                  {plus}
                </button>
              ) : (
                <NewMenu className={styles.newWrap} buttonClassName={styles.newCard} button={plus} onNewDeck={onNewDeck} onNewFolder={onNewFolder} />
              )}
            </li>
          )}
          {shownFolders.map((f) => (
            <li key={f.id} className={styles.deck}>
              <button {...cardProps(f.id, () => onOpenFolder(f.id))}>
                {mark}
                <span className={`${styles.cover} ${styles.folder}`}>
                  <FolderArt />
                </span>
                <span className={styles.cardName}>{f.name}</span>
                <span className={styles.cardMeta}>
                  <span className={styles.folderBadge}>폴더</span> {cardDate(f.createdAt)}
                </span>
              </button>
              {!selecting && (
                <Menu label={`${f.name} 폴더 메뉴`} className={styles.cardMenu}>
                  <StarItem on={!!f.starredAt} onToggle={(on) => void run(setStarred(f, on))} />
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
              )}
            </li>
          ))}
          {decks.map((p) => (
            <li key={p.id} className={styles.deck}>
              <button {...cardProps(p.id, () => onOpen(p.id))}>
                {mark}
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
              {!selecting && (
                <Menu label={`${p.name} 메뉴`} className={styles.cardMenu}>
                  <DeckMenu
                    deck={p}
                    folders={folders}
                    onStar={(on) => void run(setStarred(p, on))}
                    onEdit={() => setDialog({ type: "info", deck: p })}
                    onMove={(id) => void run(moveToFolder(p.id, id))}
                    onNewFolder={() => setDialog({ type: "newFolderFor", deck: p })}
                    onDelete={() => setDialog({ type: "deleteDeck", deck: p })}
                  />
                </Menu>
              )}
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

      {selecting && (
        <div className={styles.pickBar} role="toolbar" aria-label="선택한 항목">
          <span className={styles.pickCount} role="status">
            {pickedCount}개 선택
          </span>
          <button
            type="button"
            className={styles.tool}
            aria-label="전체 선택"
            title="전체 선택"
            aria-pressed={allPicked}
            onClick={() => setPicked(new Set(allPicked ? [] : [...decks, ...shownFolders].map((i) => i.id)))}
          >
            <SelectAllIcon width={22} height={22} />
          </button>
          {/* No folders inside a folder, so moving is for decks alone. */}
          {pickedDecks.length > 0 && pickedFolders.length === 0 ? (
            <Menu label="폴더로 옮기기" buttonClassName={styles.tool} button={<FolderIcon width={22} height={22} />}>
              <FolderChoices
                folders={folders}
                from={pickedDecks.map((p) => p.folderId)}
                onMove={(id) => void run(moveDecks(deckIds, id))}
                onNewFolder={() => setDialog({ type: "newFolderForPicked" })}
              />
            </Menu>
          ) : (
            <button type="button" className={styles.tool} aria-label="폴더로 옮기기" title="폴더로 옮기기" disabled>
              <FolderIcon width={22} height={22} />
            </button>
          )}
          <button
            type="button"
            className={styles.tool}
            aria-label="삭제"
            title="삭제"
            disabled={pickedCount === 0}
            onClick={() => setDialog({ type: "deletePicked" })}
          >
            <TrashIcon width={22} height={22} />
          </button>
          <button type="button" className={styles.tool} aria-label="선택 끝내기" title="선택 끝내기" onClick={stopSelecting}>
            <CloseIcon width={22} height={22} />
          </button>
        </div>
      )}

      {dialog?.type === "newFolderForPicked" && (
        <FolderDialog
          onClose={() => setDialog(null)}
          onSubmit={async (name) => {
            await moveDecks(deckIds, (await createFolder(name)).id);
            setDialog(null);
            stopSelecting();
          }}
        />
      )}
      {dialog?.type === "deletePicked" && (
        <ConfirmDialog
          title={`${pickedCount}개를 삭제하시겠어요?`}
          confirmLabel="삭제하기"
          danger
          onConfirm={() => void run(deleteItems(deckIds, pickedFolders.map((f) => f.id)))}
          onCancel={() => setDialog(null)}
        >
          {pickedDecks.length > 0 && (
            <p>발표 {pickedDecks.length}개의 대본과 연습 기록도 함께 사라져요. 되돌릴 수 없어요.</p>
          )}
          {pickedFolders.length > 0 && (
            <p>
              폴더 {pickedFolders.length}개는 폴더만 지워져요. {pickedDecks.length > 0 ? "선택하지 않은 " : "안에 있는 "}
              발표는 내 발표로 나와요.
            </p>
          )}
        </ConfirmDialog>
      )}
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

function SortMenu({ sort, onChange }: { sort: Sort; onChange: (sort: Sort) => void }) {
  return (
    <>
      {SORTS.map(({ key, label }) => (
        // Names start at ㄱ, dates at the newest.
        <MenuItem key={key} checked={sort.key === key} onClick={() => onChange({ key, asc: key === "name" })}>
          {label}
        </MenuItem>
      ))}
      <hr />
      <MenuItem checked={sort.asc} onClick={() => onChange({ ...sort, asc: true })}>
        오름차순
      </MenuItem>
      <MenuItem checked={!sort.asc} onClick={() => onChange({ ...sort, asc: false })}>
        내림차순
      </MenuItem>
    </>
  );
}

/** Where decks can go; a folder they are all in already is left out. */
function FolderChoices({
  folders,
  from,
  onMove,
  onNewFolder,
}: {
  folders: Folder[];
  from: (string | undefined)[];
  onMove: (folderId: string | undefined) => void;
  onNewFolder: () => void;
}) {
  const icon = { width: 16, height: 16 };
  return (
    <>
      {folders.some((f) => from.includes(f.id)) && (
        <MenuItem icon={<FileIcon {...icon} />} onClick={() => onMove(undefined)}>
          폴더에서 꺼내기
        </MenuItem>
      )}
      {folders
        .filter((f) => from.some((id) => id !== f.id))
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

/** 즐겨찾기, first in the ⋮ of decks and folders; the star is filled once it is one. */
function StarItem({ on, onToggle }: { on: boolean; onToggle: (on: boolean) => void }) {
  return (
    <MenuItem
      icon={<StarIcon width={16} height={16} fill={on ? "currentColor" : "none"} />}
      onClick={() => onToggle(!on)}
    >
      {on ? "즐겨찾기 해제" : "즐겨찾기"}
    </MenuItem>
  );
}

/** What a deck's ⋮ holds. 폴더로 옮기기 swaps the list for the folders. */
function DeckMenu({
  deck,
  folders,
  onStar,
  onEdit,
  onMove,
  onNewFolder,
  onDelete,
}: {
  deck: Project;
  folders: Folder[];
  onStar: (on: boolean) => void;
  onEdit: () => void;
  onMove: (folderId: string | undefined) => void;
  onNewFolder: () => void;
  onDelete: () => void;
}) {
  const [moving, setMoving] = useState(false);
  const icon = { width: 16, height: 16 };

  if (moving) {
    return <FolderChoices folders={folders} from={[deck.folderId]} onMove={onMove} onNewFolder={onNewFolder} />;
  }
  return (
    <>
      <StarItem on={!!deck.starredAt} onToggle={onStar} />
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
