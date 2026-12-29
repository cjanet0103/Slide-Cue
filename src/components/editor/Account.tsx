"use client";

import { useState } from "react";
import { authClient } from "@/lib/authClient";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LogoutIcon, TrashIcon, UserIcon } from "@/components/ui/Icons";
import { Menu, MenuItem } from "@/components/ui/Menu";
import styles from "./Shell.module.css";

/** Who is signed in, at the foot of the menu; nothing before they are. */
export function Account() {
  const { data } = authClient.useSession();
  const [leaving, setLeaving] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  if (!data) return null;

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
        label={`계정 ${data.user.email}`}
        buttonClassName={styles.navItem}
        button={
          <>
            <UserIcon />
            <span className={styles.label}>{data.user.email}</span>
          </>
        }
      >
        <MenuItem icon={<LogoutIcon width={16} height={16} />} onClick={() => void authClient.signOut()}>
          로그아웃
        </MenuItem>
        <MenuItem
          icon={<TrashIcon width={16} height={16} />}
          onClick={() => {
            setFailed(null);
            setLeaving(true);
          }}
        >
          탈퇴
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
