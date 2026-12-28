import type { ReactNode } from "react";
import { FolderPlusIcon, UploadIcon } from "@/components/ui/Icons";
import { Menu, MenuItem } from "@/components/ui/Menu";

interface Props {
  button: ReactNode;
  className?: string;
  buttonClassName: string;
  onNewDeck: () => void;
  onNewFolder: () => void;
}

/** 새로 만들기: a deck from a PDF, or a folder. */
export function NewMenu({ button, className, buttonClassName, onNewDeck, onNewFolder }: Props) {
  return (
    <Menu label="새로 만들기" large className={className} buttonClassName={buttonClassName} button={button}>
      <MenuItem icon={<UploadIcon />} onClick={onNewDeck}>
        PDF 올리기
      </MenuItem>
      <MenuItem icon={<FolderPlusIcon />} onClick={onNewFolder}>
        새 폴더
      </MenuItem>
    </Menu>
  );
}
