"use client";

import { authClient } from "@/lib/authClient";
import { PASS_READY } from "@/lib/passClient";
import { ChatIcon, LogoutIcon, PassIcon, SettingsIcon, UserIcon } from "@/components/ui/Icons";
import { Menu, MenuItem } from "@/components/ui/Menu";
import styles from "./Shell.module.css";

/** 이세은 → 세은, Dana Kim → D: what fits in the round picture. */
export const initials = (name: string) => (/^[가-힣]{2,}$/.test(name) ? name.slice(-2) : name.slice(0, 1).toUpperCase());

/** The foot of the sidebar: 로그인하기, or who is signed in with a menu that opens upwards. */
export function Account({
  onLogin,
  onSettings,
  onAccount,
  onInquiry,
  onPass,
}: {
  onLogin: () => void;
  onSettings: () => void;
  onAccount: () => void;
  onInquiry: () => void;
  onPass: () => void;
}) {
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
        <MenuItem icon={<UserIcon />} onClick={onAccount}>
          내 계정
        </MenuItem>
        <MenuItem icon={<ChatIcon />} onClick={onInquiry}>
          피드백 남기기
        </MenuItem>
        {PASS_READY && (
          <MenuItem icon={<PassIcon />} onClick={onPass}>
            구독
          </MenuItem>
        )}
        <hr className={styles.menuRule} />
        <MenuItem icon={<LogoutIcon />} onClick={() => void authClient.signOut()}>
          로그아웃
        </MenuItem>
      </Menu>
    </div>
  );
}
