import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import type { Folder, Project } from "@/lib/db";

interface Props {
  item: Project | Folder;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asked before a deck or a folder goes, in 내 발표 and in the menu alike. */
export function DeleteDialog({ item, onConfirm, onCancel }: Props) {
  const isDeck = "pageCount" in item;
  return (
    <ConfirmDialog
      title={isDeck ? "발표를 삭제하시겠어요?" : "폴더를 삭제하시겠어요?"}
      confirmLabel="삭제하기"
      danger
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>
        <strong>{item.name}</strong>
        {isDeck
          ? "의 대본과 연습 기록도 함께 사라져요. 되돌릴 수 없어요."
          : " 폴더만 지워져요. 안에 있는 발표는 내 발표로 나와요."}
      </p>
    </ConfirmDialog>
  );
}
