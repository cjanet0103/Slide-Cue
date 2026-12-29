"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { authClient } from "@/lib/authClient";
import { createFolder, createProject, db, markOpened } from "@/lib/db";
import { byRecent } from "@/lib/library";
import { offerSample } from "@/lib/sample";
import { FileIcon, FolderIcon, PlusIcon, SidebarIcon } from "@/components/ui/Icons";
import { Account } from "./Account";
import { FolderDialog } from "./FolderDialog";
import { Library } from "./Library";
import { LoginDialog } from "./LoginDialog";
import { NewMenu } from "./NewMenu";
import { Workspace } from "./Workspace";
import { ProjectInfoDialog } from "./ProjectInfoDialog";
import styles from "./Shell.module.css";

const RECENT_COUNT = 8;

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
  const [askLogin, setAskLogin] = useState(false);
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

  const newDeck = () => void needsLogin().then((ask) => (ask ? setAskLogin(true) : setCreating("deck")));

  // Back from Google: go on with the upload.
  const here = libraryPath(params.get("folder"));
  const backFromLogin = params.get("new") === "deck";
  const loginFailed = params.has("error");
  useEffect(() => {
    if (!backFromLogin) return;
    // Not the router: it left the address as it was, and a reload would open the upload again.
    window.history.replaceState(null, "", here);
    void needsLogin().then((ask) => (ask ? setAskLogin(true) : setCreating("deck")));
  }, [backFromLogin, here]);

  const newFolder = () => setCreating("folder");

  return (
    <div className={`${styles.shell} ${collapsed ? styles.collapsed : ""}`}>
      <aside className={styles.sidebar} aria-label="메뉴">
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
            className={`${styles.navItem} ${openId === null ? styles.navItemActive : ""}`}
            onClick={() => goLibrary()}
            title="내 발표"
          >
            <FolderIcon />
            <span className={styles.label}>내 발표</span>
          </button>
        </nav>

        {!collapsed && projects && projects.length > 0 && (
          <>
            <h2 className={styles.eyebrow}>최근</h2>
            <ul className={styles.fileList}>
              {projects.slice(0, RECENT_COUNT).map((p) => (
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
              ))}
            </ul>
          </>
        )}
        <Account />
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
          onClose={() => {
            setAskLogin(false);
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
