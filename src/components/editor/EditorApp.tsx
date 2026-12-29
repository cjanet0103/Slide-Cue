"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { authClient } from "@/lib/authClient";
import { createFolder, createProject, db, markOpened, type Project } from "@/lib/db";
import { byRecent } from "@/lib/library";
import { offerSample } from "@/lib/sample";
import { FileIcon, FolderIcon, FolderOpenIcon, PlusIcon, SidebarIcon } from "@/components/ui/Icons";
import { Account } from "./Account";
import { FolderDialog } from "./FolderDialog";
import { Library } from "./Library";
import { LoginDialog } from "./LoginDialog";
import { NewMenu } from "./NewMenu";
import { Workspace } from "./Workspace";
import { ProjectInfoDialog } from "./ProjectInfoDialog";
import styles from "./Shell.module.css";

const libraryPath = (folderId?: string | null) => (folderId ? `/app?folder=${folderId}` : "/app");

/** Their own PDF needs a login. If the login server can't be reached, rehearsing matters more: let them. */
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
  const [creating, setCreating] = useState<"deck" | "folder" | null>(null);
  const [askLogin, setAskLogin] = useState<"upload" | "only" | null>(null);
  /** Folders opened or closed by hand in the menu; the rest are open while they, or a deck in them, are on the screen. */
  const [unfolded, setUnfolded] = useState<Record<string, boolean>>({});
  const [collapsedByUser, setCollapsedByUser] = useState<boolean | null>(null);

  const projects = useLiveQuery(() => db.projects.toArray().then((all) => all.sort(byRecent)), []);
  const folders = useLiveQuery(() => db.folders.orderBy("createdAt").toArray(), []);
  const requested = params.get("project");
  const openId = projects && requested && projects.some((p) => p.id === requested) ? requested : null;

  const folder = openId === null ? folders?.find((f) => f.id === params.get("folder")) : undefined;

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

  const deckItem = (p: Project) => (
    <li key={p.id}>
      <button
        type="button"
        className={`${styles.navItem} ${p.id === openId ? styles.navItemActive : ""}`}
        onClick={() => openProject(p.id)}
        aria-current={p.id === openId ? "page" : undefined}
      >
        <FileIcon />
        <span className={styles.label}>{p.name}</span>
      </button>
    </li>
  );

  const newDeck = () => void needsLogin().then((ask) => (ask ? setAskLogin("upload") : setCreating("deck")));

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

  const newFolder = () => setCreating("folder");

  return (
    <div data-app className={`${styles.shell} ${collapsed ? styles.collapsed : ""}`}>
      <aside className={`${styles.sidebar} ${openId === null ? styles.roomy : ""}`} aria-label="메뉴">
        <div className={styles.sidebarTop}>
          {!collapsed && (
            <Link href="/" className={styles.brand}>
              SlideCue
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
            onNewDeck={newDeck}
            onNewFolder={newFolder}
          />
          <button
            type="button"
            className={`${styles.navItem} ${openId === null && !folder ? styles.navItemActive : ""}`}
            onClick={() => goLibrary()}
            title="내 발표"
          >
            <FolderIcon />
            <span className={styles.label}>내 발표</span>
          </button>
        </nav>

        {!collapsed && projects && folders && projects.length + folders.length > 0 && (
          <>
            <h2 className={styles.eyebrow}>전체</h2>
            <ul className={styles.fileList}>
              {folders.map((f) => {
                const open = isUnfolded(f.id);
                const inside = projects.filter((p) => p.folderId === f.id);
                return (
                  <li key={f.id}>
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
                    {open && (
                      <ul className={styles.inFolder}>
                        {inside.length > 0 ? inside.map(deckItem) : <li className={styles.emptyFolder}>비어 있어요</li>}
                      </ul>
                    )}
                  </li>
                );
              })}
              {/* Last opened first */}
              {projects.filter((p) => !folders.some((f) => f.id === p.folderId)).map(deckItem)}
            </ul>
          </>
        )}
        <Account onLogin={() => setAskLogin("only")} />
      </aside>

      <main className={styles.content}>
        {projects === undefined || folders === undefined ? null : openId ? (
          <Workspace key={openId} projectId={openId} initialRunId={params.get("run")} onBack={() => goLibrary(projects.find((p) => p.id === openId)?.folderId)} />
        ) : (
          <Library
            key={folder?.id}
            projects={projects}
            folders={folders}
            folder={folder}
            onNewDeck={newDeck}
            onNewFolder={newFolder}
            onOpen={openProject}
            onOpenFolder={goLibrary}
          />
        )}
      </main>

      {(askLogin || loginFailed) && (
        <LoginDialog
          backTo={here}
          failed={loginFailed}
          forUpload={askLogin ? askLogin === "upload" : params.get("login") !== "only"}
          onClose={() => {
            setAskLogin(null);
            if (loginFailed) window.history.replaceState(null, "", here);
          }}
        />
      )}
      {creating === "deck" && (
        <ProjectInfoDialog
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
