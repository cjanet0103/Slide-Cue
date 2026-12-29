"use client";

import { useState } from "react";
import { authClient } from "@/lib/authClient";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FileIcon, InfoIcon, LockIcon, LogoutIcon, TrashIcon, UserIcon } from "@/components/ui/Icons";
import { Menu, MenuItem, MenuLink } from "@/components/ui/Menu";
import styles from "./Shell.module.css";

/** 이세은 → 세은, Dana Kim → D: what fits in the round picture. */
const initials = (name: string) => (/^[가-힣]{2,}$/.test(name) ? name.slice(-2) : name.slice(0, 1).toUpperCase());

/** The foot of the sidebar: 로그인하기, or who is signed in with a menu that opens upwards. */
export function Account({ onLogin }: { onLogin: () => void }) {
  const { data, isPending } = authClient.useSession();
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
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

  const leave = async () => {
    const { error } = await authClient.deleteUser();
    if (!error) return setLeaving(false);
    // The server lets only a login of the last day be deleted, so nobody else at this computer can.
    setFailed(
      error.code === "SESSION_EXPIRED"
        ? "안전을 위해 로그아웃한 뒤 다시 로그인하고 탈퇴해 주세요."
        : "탈퇴하지 못했어요. 다시 시도해 주세요.",
    );
  };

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
        <MenuItem
          icon={<TrashIcon />}
          onClick={() => {
            setFailed(null);
            setLeaving(true);
          }}
        >
          탈퇴하기
        </MenuItem>
      </Menu>
      {leaving && (
        <ConfirmDialog
          title="탈퇴하시겠어요?"
          confirmLabel="탈퇴하기"
          danger
          onConfirm={() => void leave()}
          onCancel={() => setLeaving(false)}
        >
          <p>로그인 정보가 서버에서 바로 지워져요. 이 브라우저에 있는 발표는 그대로 남아요.</p>
          {failed && <p role="alert">{failed}</p>}
        </ConfirmDialog>
      )}
    </div>
  );
}
