import type { Sticker } from "@/lib/stickers";
import { StickerArt, stickerPlace } from "./StickerArt";
import styles from "./FolderArt.module.css";

/** The folder's body is exactly a 16:9 slide, 480 x 270; the tab stands out above it. */
export const FOLDER_VIEW = "0 -18 480 288";

/** A paper file folder: only the tab at the top right stands out above the body, and the sheet inside shows where the front is cut away. */
export function FolderArt({ stickers = [] }: { stickers?: Sticker[] }) {
  return (
    // Two pictures, so the front can tip forward on its own, with what is stuck on it
    <>
      <svg viewBox={FOLDER_VIEW} className={styles.art} aria-hidden="true">
        <path className={styles.back} d="M0 29Q0 0 29 0H299C312 0 310 -18 323 -18H451Q480 -18 480 11V270H0Z" />
        <path className={styles.paper} d="M14 42Q14 14 42 14H448Q476 14 476 42V200H14Z" />
      </svg>
      <svg viewBox={FOLDER_VIEW} className={`${styles.art} ${styles.cover}`} aria-hidden="true">
        <path className={styles.front} d="M0 39Q0 10 29 10H299C312 10 310 30 323 30H451Q480 30 480 59V270H0Z" />
        {stickers.map((s) => (
          <g key={s.id} transform={stickerPlace(s)}>
            <StickerArt kind={s.kind} flat />
          </g>
        ))}
      </svg>
    </>
  );
}
