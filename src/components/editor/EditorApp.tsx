"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { Logo } from "@/components/brand/Logo";
import { authClient } from "@/lib/authClient";
import { createFolder, createProject, db, deleteFolder, deleteProject, markOpened, setStarred, type Folder, type Project } from "@/lib/db";
import { dayOf } from "@/lib/calendar";
import { byRecent, starred } from "@/lib/library";
import { PASS_READY } from "@/lib/passClient";
import { offerSample, SAMPLE_ID } from "@/lib/sample";
import { FileIcon, FolderIcon, FolderOpenIcon, HomeIcon, MoreIcon, PlusIcon, SidebarIcon, StickerIcon, TrashIcon } from "@/components/ui/Icons";
import { Menu, MenuItem } from "@/components/ui/Menu";
import { Account } from "./Account";
import { AccountPage } from "./AccountPage";
import { CalendarPage } from "./CalendarPage";
import { DecorateFolder } from "./DecorateFolder";
import { DeleteDialog } from "./DeleteDialog";
import { FirstTalk } from "./FirstTalk";
import { FolderDialog } from "./FolderDialog";
import { InquiryDialog } from "./InquiryDialog";
import { Library, StarItem } from "./Library";
import { LoginDialog } from "./LoginDialog";
import { MiniCalendar } from "./MiniCalendar";
import { NewMenu } from "./NewMenu";
import { PassPage } from "./PassPage";
import { useFirstTalkSeen, useTheme, writeFirstTalkSeen } from "@/lib/prefs";
import { Settings } from "./Settings";
import { Workspace } from "./Workspace";
import { ProjectInfoDialog } from "./ProjectInfoDialog";
import styles from "./Shell.module.css";

const libraryPath = (folderId?: string | null) => (folderId ? `/app?folder=${folderId}` : "/app");

/** The address may hold anything: only a day or a month counts. */
const readAt = (at: string | null) => (at && /^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/.test(at) ? at : dayOf(new Date()));

/** A second PDF of their own needs a login. If the login server can't be reached, rehearsing matters more: let them. */
async function needsLogin(): Promise<boolean> {
  try {
    const { data, error } = await authClient.getSession();
    return !data && !error;
  } catch {
    return false;
  }
}

export function EditorApp() {
  const router = useRouter();
  const params = useSearchParams();
  useTheme();
  const [creating, setCreating] = useState<"deck" | "folder" | null>(null);
  /** The day in the calendar a new PDF is uploaded for. */
  const [newDay, setNewDay] = useState<string>();
  const [writing, setWriting] = useState(false);
  const session = authClient.useSession();
  const [askLogin, setAskLogin] = useState<"upload" | "only" | null>(null);
  /** Folders opened or closed by hand in the menu; the rest are open while they, or a deck in them, are on the screen. */
  const [unfolded, setUnfolded] = useState<Record<string, boolean>>({});
  const [deleting, setDeleting] = useState<Project | Folder | null>(null);
  const [deleteFailed, setDeleteFailed] = useState(false);
  const [collapsedByUser, setCollapsedByUser] = useState<boolean | null>(null);

  const projects = useLiveQuery(() => db.projects.toArray().then((all) => all.sort(byRecent)), []);
  const folders = useLiveQuery(() => db.folders.orderBy("createdAt").toArray(), []);
  const events = useLiveQuery(() => db.events.toArray().then((all) => all.sort((a, b) => a.createdAt - b.createdAt)), []);
  const requested = params.get("project");
  const deckId = projects && requested && projects.some((p) => p.id === requested) ? requested : null;
  /** 설정, 내 계정, 구독, 캘린더 and 폴더 꾸미기 lie over the deck or folder in the address, which 뒤로 goes back to. */
  const decorated = folders?.find((f) => f.id === params.get("decorate"));
  const over = params.has("settings") ? "settings" : params.has("calendar") ? "calendar" : params.has("account") ? "account" : PASS_READY && params.has("pass") ? "pass" : decorated ? "decorate" : null;
  const openId = over ? null : deckId;

  const folder = openId === null && !over ? folders?.find((f) => f.id === params.get("folder")) : undefined;

  /** Someone without a talk of their own is asked about their first one; it stays until they open what they made. */
  const firstTalkSeen = useFirstTalkSeen();
  const [firstMade, setFirstMade] = useState(false);
  const hasOwn = projects && folders && (folders.length > 0 || projects.some((p) => p.id !== SAMPLE_ID));
  const firstTalk = !firstTalkSeen && !over && !requested && (firstMade || hasOwn === false);
  useEffect(() => {
    if (hasOwn && !firstTalkSeen && !firstMade) writeFirstTalkSeen();
  }, [hasOwn, firstTalkSeen, firstMade]);

  /** Only the buttons on the public pages lead to the questions: whoever opens the address itself sees the landing page first. */
  const toLanding = firstTalk && !firstMade && !params.has("start") && !params.has("error");
  useEffect(() => {
    if (toLanding) router.replace("/");
  }, [toLanding, router]);

  const empty = projects && folders && projects.length + folders.length === 0;
  useEffect(() => {
    // Without the sample the list is simply empty.
    if (empty !== undefined) offerSample(empty).catch(() => {});
  }, [empty]);

  useEffect(() => {
    // Only orders 최근: a failure changes nothing else.
    if (openId) markOpened(openId).catch(() => {});
  }, [openId]);

  // The workspace needs room for slides + scripts, so the menu folds to icons there by default.
  const collapsed = collapsedByUser ?? openId !== null;

  const openProject = (id: string) => {
    setCollapsedByUser(null);
    router.push(`/app?project=${id}`);
  };
  const openOver = (page: "settings" | "calendar" | "account" | "pass" | "decorate", value = "1") => {
    setCollapsedByUser(null);
    const behind = deckId ? `/app?project=${deckId}` : libraryPath(params.get("folder"));
    router.push(`${behind}${behind.includes("?") ? "&" : "?"}${page}=${value}`);
  };
  const openCalendar = (at: string) => openOver("calendar", at);
  /** 내 발표, or one folder in it. */
  const goLibrary = (folderId?: string) => {
    setCollapsedByUser(null);
    router.push(libraryPath(folderId));
  };

  const openDeck = projects?.find((p) => p.id === openId);
  const isUnfolded = (id: string) => unfolded[id] ?? (folder?.id === id || openDeck?.folderId === id);
  const pressFolder = (id: string) => {
    // From a deck it only looks inside, so the deck stays open.
    const go = openId === null && folder?.id !== id;
    setUnfolded({ ...unfolded, [id]: go || !isUnfolded(id) });
    if (go) goLibrary(id);
  };

  const remove = async (item: Project | Folder) => {
    setDeleting(null);
    setDeleteFailed(false);
    // Leave it first, so nothing on the screen still writes to it.
    if (item.id === deckId) goLibrary((item as Project).folderId);
    if (item.id === params.get("folder") || item.id === decorated?.id) goLibrary();
    try {
      await ("pageCount" in item ? deleteProject(item.id) : deleteFolder(item.id));
    } catch {
      setDeleteFailed(true);
    }
  };

  const more = (item: Project | Folder) => (
    <Menu
      floating
      label={`${item.name} 더보기`}
      className={styles.more}
      buttonClassName={styles.moreBtn}
      button={<MoreIcon width={17} height={17} />}
    >
      <StarItem
        on={!!item.starredAt}
        onToggle={(on) => void setStarred(item, on)}
      />
      {!("pageCount" in item) && (
        <MenuItem icon={<StickerIcon width={16} height={16} />} onClick={() => openOver("decorate", item.id)}>
          폴더 꾸미기
        </MenuItem>
      )}
      <MenuItem icon={<TrashIcon width={16} height={16} />} onClick={() => setDeleting(item)}>
        삭제
      </MenuItem>
    </Menu>
  );

  const deckItem = (p: Project) => (
    <li key={p.id} className={styles.row}>
      <button
        type="button"
        className={`${styles.navItem} ${p.id === openId ? styles.navItemActive : ""}`}
        onClick={() => openProject(p.id)}
        aria-current={p.id === openId ? "page" : undefined}
      >
        <FileIcon />
        <span className={styles.label}>{p.name}</span>
      </button>
      {more(p)}
    </li>
  );

  const folderItem = (f: Folder) => {
    const open = isUnfolded(f.id);
    const inside = (projects ?? []).filter((p) => p.folderId === f.id);
    return (
      <li key={f.id}>
        <div className={styles.row}>
          <button
            type="button"
            className={`${styles.navItem} ${folder?.id === f.id ? styles.navItemActive : ""}`}
            onClick={() => pressFolder(f.id)}
            aria-expanded={open}
            aria-current={folder?.id === f.id ? "page" : undefined}
          >
            {open ? <FolderOpenIcon /> : <FolderIcon />}
            <span className={styles.label}>{f.name}</span>
          </button>
          {more(f)}
        </div>
        {open && (
          <ul className={styles.inFolder}>
            {inside.length > 0 ? inside.map(deckItem) : <li className={styles.emptyFolder}>비어 있어요</li>}
          </ul>
        )}
      </li>
    );
  };

  /** A favourite is not listed again under 최근, but a deck kept in a folder stays in it too. */
  const favourites = starred<Project | Folder>([...(folders ?? []), ...(projects ?? [])]);
  const recentFolders = (folders ?? []).filter((f) => !f.starredAt);
  /** Last opened first */
  const recentDecks = (projects ?? []).filter((p) => !p.starredAt && !folders?.some((f) => f.id === p.folderId));

  const newDeck = (day?: string) => {
    setNewDay(day);
    // The first one goes without a login (SEEUN, 2027-01-01): that is asked once they come back for more, or for AI feedback.
    if (!projects?.some((p) => p.id !== SAMPLE_ID)) return setCreating("deck");
    void needsLogin().then((ask) => (ask ? setAskLogin("upload") : setCreating("deck")));
  };

  // Back from Google: go on with the upload.
  const here = libraryPath(params.get("folder"));
  const backFromLogin = params.get("new") === "deck";
  const loginFailed = params.has("error");
  useEffect(() => {
    if (!backFromLogin) return;
    // Not the router: it left the address as it was, and a reload would open the upload again.
    window.history.replaceState(null, "", here);
    void needsLogin().then((ask) => (ask ? setAskLogin("upload") : setCreating("deck")));
  }, [backFromLogin, here]);

  const closeInquiry = useCallback(() => setWriting(false), []);
  const newFolder = () => setCreating("folder");

  const goBehind = () => (deckId ? openProject(deckId) : goLibrary(params.get("folder") ?? undefined));

  const loginDialog = (askLogin || loginFailed) && (
    <LoginDialog
      backTo={here}
      failed={loginFailed}
      forUpload={askLogin ? askLogin === "upload" : params.get("login") !== "only"}
      onClose={() => {
        setAskLogin(null);
        if (loginFailed) window.history.replaceState(null, "", here);
      }}
    />
  );

  if (toLanding) return null;
  if (firstTalk)
    return (
      <>
        <FirstTalk
          onCreate={async (info, file, pageCount, thumbnail) => {
            setFirstMade(true);
            return (await createProject(info, file, pageCount, thumbnail)).id;
          }}
          onOpen={(id) => {
            writeFirstTalkSeen();
            openProject(id);
          }}
          onSkip={writeFirstTalkSeen}
        />
        {loginDialog}
      </>
    );

  return (
    <div data-app className={`${styles.shell} ${collapsed ? styles.collapsed : ""}`}>
      <aside className={`${styles.sidebar} ${openId === null ? styles.roomy : ""}`} aria-label="메뉴">
        <div className={styles.sidebarTop}>
          {!collapsed && (
            <Link href="/" className={styles.brand}>
              <Logo height={16} />
            </Link>
          )}
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => setCollapsedByUser(!collapsed)}
            aria-label={collapsed ? "메뉴 펼치기" : "메뉴 접기"}
            title={collapsed ? "메뉴 펼치기" : "메뉴 접기"}
          >
            <SidebarIcon />
          </button>
        </div>

        <nav className={styles.nav}>
          <NewMenu
            buttonClassName={styles.navItem}
            button={
              <>
                <PlusIcon />
                <span className={styles.label}>새로 만들기</span>
              </>
            }
            onNewDeck={() => newDeck()}
            onNewFolder={newFolder}
          />
          <button
            type="button"
            className={`${styles.navItem} ${openId === null && !folder && !over ? styles.navItemActive : ""}`}
            onClick={() => goLibrary()}
            title="내 발표"
          >
            <HomeIcon />
            <span className={styles.label}>내 발표</span>
          </button>
          <MiniCalendar projects={projects ?? []} active={over === "calendar"} onOpen={openCalendar} />
        </nav>

        {!collapsed && projects && folders && projects.length + folders.length > 0 && (
          <div className={styles.lists}>
            {favourites.length > 0 && (
              <section className={styles.listGroup} aria-labelledby="menu-starred">
                <h2 id="menu-starred" className={styles.eyebrow}>
                  즐겨찾기
                </h2>
                <ul className={styles.fileList}>
                  {favourites.map((i) => ("pageCount" in i ? deckItem(i) : folderItem(i)))}
                </ul>
              </section>
            )}
            {recentFolders.length + recentDecks.length > 0 && (
              <section className={styles.listGroup} aria-labelledby="menu-recent">
                <h2 id="menu-recent" className={styles.eyebrow}>
                  최근
                </h2>
                <ul className={styles.fileList}>
                  {recentFolders.map(folderItem)}
                  {recentDecks.map(deckItem)}
                </ul>
              </section>
            )}
          </div>
        )}
        <Account
          onLogin={() => setAskLogin("only")}
          onSettings={() => openOver("settings")}
          onAccount={() => openOver("account")}
          onInquiry={() => setWriting(true)}
          onPass={() => openOver("pass")}
        />
      </aside>

      <main className={styles.content}>
        {deleteFailed && (
          <p className={styles.errorBar} role="alert">
            삭제하지 못했어요. 다시 시도해 주세요.
          </p>
        )}
        {projects === undefined || folders === undefined ? null : over === "settings" ? (
          <Settings onBack={goBehind} />
        ) : over === "calendar" ? (
          events && (
            <CalendarPage
              key={params.get("calendar")}
              projects={projects}
              events={events}
              at={readAt(params.get("calendar"))}
              onBack={goBehind}
              onOpenDeck={openProject}
              onNewDeck={newDeck}
            />
          )
        ) : over === "account" ? (
          <AccountPage onBack={goBehind} onLogin={() => setAskLogin("only")} onPass={() => openOver("pass")} />
        ) : over === "pass" ? (
          <PassPage onBack={goBehind} onLogin={() => setAskLogin("only")} />
        ) : over === "decorate" && decorated ? (
          <DecorateFolder key={decorated.id} folder={decorated} onBack={goBehind} />
        ) : openId ? (
          <Workspace key={openId} projectId={openId} initialRunId={params.get("run")} onBack={() => goLibrary(projects.find((p) => p.id === openId)?.folderId)} />
        ) : (
          <Library
            key={folder?.id}
            projects={projects}
            folders={folders}
            folder={folder}
            onNewDeck={() => newDeck()}
            onNewFolder={newFolder}
            onOpen={openProject}
            onOpenFolder={goLibrary}
            onDecorate={(id) => openOver("decorate", id)}
          />
        )}
      </main>

      {deleting && (
        <DeleteDialog item={deleting} onConfirm={() => void remove(deleting)} onCancel={() => setDeleting(null)} />
      )}
      {writing && (
        <InquiryDialog email={session.data?.user.email} onClose={closeInquiry} />
      )}
      {loginDialog}
      {creating === "deck" && (
        <ProjectInfoDialog
          initialWhen={newDay}
          onClose={() => setCreating(null)}
          onSubmit={async (info, pdf) => {
            if (!pdf) return;
            const project = await createProject(info, pdf.file, pdf.pageCount, pdf.thumbnail, folder?.id);
            setCreating(null);
            openProject(project.id);
          }}
        />
      )}
      {creating === "folder" && (
        <FolderDialog
          onClose={() => setCreating(null)}
          onSubmit={async (name) => {
            const created = await createFolder(name);
            setCreating(null);
            goLibrary(created.id);
          }}
        />
      )}
    </div>
  );
}
