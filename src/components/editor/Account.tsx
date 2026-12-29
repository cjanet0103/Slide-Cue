"use client";

import { authClient } from "@/lib/authClient";
import { PASS_READY } from "@/lib/passClient";
import { FileIcon, InfoIcon, LockIcon, LogoutIcon, PassIcon, SettingsIcon, UserIcon } from "@/components/ui/Icons";
import { Menu, MenuItem, MenuLink } from "@/components/ui/Menu";
import styles from "./Shell.module.css";

/** 이세은 → 세은, Dana Kim → D: what fits in the round picture. */
const initials = (name: string) => (/^[가-힣]{2,}$/.test(name) ? name.slice(-2) : name.slice(0, 1).toUpperCase());

/** The foot of the sidebar: 로그인하기, or who is signed in with a menu that opens upwards. */
export function Account({ onLogin, onSettings, onPass }: { onLogin: () => void; onSettings: () => void; onPass: () => void }) {
  const { data, isPending } = authClient.useSession();
  if (isPending) return null; // not a login button that turns into a name a moment later
  if (!data)
    return (
      <div className={styles.account}>
        <button type="button" className={styles.navItem} onClick={onLogin} title="로그인하기">
          <UserIcon />
          <span className={styles.label}>로그인하기</span>
        </button>
      </div>
    );

  const { email } = data.user;
  const name = data.user.name.trim() || email;

  return (
    <div className={styles.account}>
      <Menu
        label={`계정 ${email}`}
        large
        buttonClassName={`${styles.navItem} ${styles.accountButton}`}
        button={
          <>
            <span className={styles.avatar} aria-hidden="true">
              {initials(name)}
            </span>
            <span className={styles.label}>{name}</span>
          </>
        }
      >
        <div className={styles.who} role="presentation">
          <strong>{name}</strong>
          {name !== email && <span>{email}</span>}
        </div>
        <MenuItem icon={<SettingsIcon />} onClick={onSettings}>
          설정
        </MenuItem>
        {PASS_READY && (
          <MenuItem icon={<PassIcon />} onClick={onPass}>
            이용권 관리
          </MenuItem>
        )}
        <MenuLink icon={<InfoIcon />} href="/guides/presentation-rehearsal">
          사용 방법
        </MenuLink>
        <MenuLink icon={<FileIcon />} href="/terms">
          이용약관
        </MenuLink>
        <MenuLink icon={<LockIcon />} href="/privacy">
          개인정보 처리방침
        </MenuLink>
        <hr className={styles.menuRule} />
        <MenuItem icon={<LogoutIcon />} onClick={() => void authClient.signOut()}>
          로그아웃
        </MenuItem>
      </Menu>
    </div>
  );
}
