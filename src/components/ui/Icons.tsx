import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement>;

const base = (props: P) => ({
  width: 20,
  height: 20,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
  ...props,
});

export const PlusIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const HomeIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 10.8 12 4l8 6.8V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
    <path d="M9.5 20v-5.5h5V20" />
  </svg>
);

export const StarIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />
  </svg>
);

/** A magic wand: what the AI does. */
export const WandIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="m4.2 17.6 11-11a1.55 1.55 0 0 1 2.2 2.2l-11 11a1.55 1.55 0 0 1-2.2-2.2zM12.9 8.9l2.2 2.2" />
    <path d="M8 3.2v4M6 5.2h4M19 13.4v4M17 15.4h4M20.4 3.6v.01" />
  </svg>
);

export const FolderIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </svg>
);

export const FolderOpenIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 17V7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v1.5" />
    <path d="M3.2 18.2 6 11.8a2 2 0 0 1 1.8-1.3h12a1.4 1.4 0 0 1 1.3 1.9l-2.3 5.4A2 2 0 0 1 17 19H4a.9.9 0 0 1-.8-.8z" />
  </svg>
);

export const FolderPlusIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    <path d="M12 10.5v5M9.5 13h5" />
  </svg>
);

export const SelectIcon = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="m8.3 12.3 2.6 2.6 4.9-5.2" />
  </svg>
);

export const SelectAllIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="m3 7 1.8 1.8L8 5.5M3 16l1.8 1.8L8 14.5M12 7h9M12 16h9" />
  </svg>
);

export const SortIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 19V5M4 9l4-4 4 4M16 5v14M12.5 15.5 16 19l4-4" />
  </svg>
);

export const GridIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
    <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" />
  </svg>
);

export const LargeGridIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="4" y="4" width="16" height="16" rx="2.5" />
  </svg>
);

export const ListIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01" />
  </svg>
);

export const SearchIcon = (p: P) => (
  <svg {...base(p)}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4 4" />
  </svg>
);

export const FileIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 3v5h5" />
  </svg>
);

export const SidebarIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <path d="M9 4v16" />
  </svg>
);

export const MicIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </svg>
);

export const PlayIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M7 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L8.5 4.64A1 1 0 0 0 7 5.5z" fill="currentColor" stroke="none" />
  </svg>
);

/** Play after a bar: start from this slide, not the first. */
export const PlayFromHereIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M5 5v14" />
    <path d="M10 6.5v11a1 1 0 0 0 1.5.86l8.5-5.5a1 1 0 0 0 0-1.72l-8.5-5.5A1 1 0 0 0 10 6.5z" fill="currentColor" stroke="none" />
  </svg>
);

export const PauseIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="6.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none" />
    <rect x="14" y="5" width="3.5" height="14" rx="1" fill="currentColor" stroke="none" />
  </svg>
);

export const StopIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" />
  </svg>
);

export const UploadIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" />
    <path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4" />
  </svg>
);

export const ClockIcon = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </svg>
);

export const EyeIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

/** Closed eye, like the hide toggle in design tools. */
export const EyeOffIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3 10.5c2.2 2.6 5.3 4 9 4s6.8-1.4 9-4" />
    <path d="M6 13.4 4.5 15.6M10 14.4l-.5 2.6M14 14.4l.5 2.6M18 13.4l1.5 2.2" />
  </svg>
);

export const FullscreenIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
  </svg>
);

export const FullscreenExitIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" />
  </svg>
);

export const PencilIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" />
    <path d="M13.5 6.5l4 4" />
  </svg>
);

export const BoldIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" />
  </svg>
);

export const ItalicIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M11 5h6M7 19h6M14 5l-4 14" />
  </svg>
);

export const UnderlineIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M7 5v6a5 5 0 0 0 10 0V5M6 20h12" />
  </svg>
);

/** Panel on the right (mirror of SidebarIcon), for showing/hiding the script pane. */
export const PanelRightIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <path d="M15 4v16" />
  </svg>
);

export const ArrowLeftIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M19 12H5M11 6l-6 6 6 6" />
  </svg>
);

export const ArrowUpIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 20V4M7 9l5-5 5 5" />
  </svg>
);

export const ArrowDownIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 4v16M7 15l5 5 5-5" />
  </svg>
);

export const UndoIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M8 5 4 9l4 4M4 9h11a5 5 0 0 1 0 10H8" />
  </svg>
);

/** A sheet with its corner peeling off. */
export const StickerIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M20 13V7a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h6zM20 13h-4a3 3 0 0 0-3 3v4" />
  </svg>
);

export const RedoIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="m16 5 4 4-4 4M20 9H9a5 5 0 0 0 0 10h7" />
  </svg>
);

export const ChevronLeftIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M15 6l-6 6 6 6" />
  </svg>
);

export const ChevronRightIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M9 6l6 6-6 6" />
  </svg>
);

export const ChevronDownIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** Simple memo: a rounded sheet with two lines. */
export const NoteIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="5" y="4" width="14" height="16" rx="2.5" />
    <path d="M9 10h6M9 14h4" />
  </svg>
);

/** A screen on a stand: the audience (projector) window. */
export const ProjectorIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="4" width="18" height="12" rx="2" />
    <path d="M12 16v4M8 20h8" />
  </svg>
);

/**
 * ⋮ (more): three dots in a row, spaced apart so they read as three dots.
 * Horizontal, not ⋮: it sits at the end of a text row and reads with it.
 */
export const MoreIcon = (p: P) => (
  <svg {...base(p)} stroke="none">
    <circle cx="12" cy="5" r="1.6" fill="currentColor" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" />
    <circle cx="12" cy="19" r="1.6" fill="currentColor" />
  </svg>
);

/** Trash can drawn to match NoteIcon: same 14×16 frame, rounded corners, two inner lines. */
export const CloseIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M7 7l10 10M17 7L7 17" />
  </svg>
);

export const CheckIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);

export const UserIcon = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4 20a8 8 0 0 1 16 0" />
  </svg>
);
export const InfoIcon = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 11.5v4.5M12 8v.01" />
  </svg>
);
export const LockIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="5" y="10.5" width="14" height="9.5" rx="2" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </svg>
);
export const LogoutIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8M10 12h11M17 8l4 4-4 4" />
  </svg>
);
export const SunIcon = (p: P) => (
  <svg {...base(p)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 3v1.6M12 19.4V21M3 12h1.6M19.4 12H21M5.6 5.6l1.2 1.2M17.2 17.2l1.2 1.2M5.6 18.4l1.2-1.2M17.2 6.8l1.2-1.2" />
  </svg>
);

export const MoonIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.2 8.2 0 1 0 10.2 10.2z" />
  </svg>
);

export const DeviceIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="3" y="4.5" width="18" height="12" rx="2" />
    <path d="M9 20h6M12 16.5V20" />
  </svg>
);

export const BellIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10z" />
    <path d="M10 20a2.2 2.2 0 0 0 4 0" />
  </svg>
);

export const PassIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M3.5 9V7.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2V9a3 3 0 0 0 0 6v1.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V15a3 3 0 0 0 0-6z" />
    <path d="M14.5 9.5v5" />
  </svg>
);

export const CalendarIcon = (p: P) => (
  <svg {...base(p)}>
    <rect x="4" y="5.5" width="16" height="14.5" rx="2.5" />
    <path d="M4 10.2h16M8.5 3.5v3.6M15.5 3.5v3.6" />
  </svg>
);

export const ChatIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M12 4.5c4.8 0 8.5 3.1 8.5 7s-3.7 7-8.5 7c-.9 0-1.8-.1-2.6-.3l-4 1.9.7-3.4c-1.6-1.3-2.6-3.1-2.6-5.2 0-3.9 3.7-7 8.5-7z" />
  </svg>
);

export const SettingsIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M10.3 3.9a1.8 1.8 0 0 1 3.4 0l.2.6a1.8 1.8 0 0 0 2.5 1l.6-.2a1.8 1.8 0 0 1 2.3 2.4l-.3.5a1.8 1.8 0 0 0 1 2.5l.6.2a1.8 1.8 0 0 1 0 3.3l-.6.2a1.8 1.8 0 0 0-1 2.5l.3.5a1.8 1.8 0 0 1-2.3 2.4l-.6-.3a1.8 1.8 0 0 0-2.5 1l-.2.6a1.8 1.8 0 0 1-3.4 0l-.2-.6a1.8 1.8 0 0 0-2.5-1l-.6.3a1.8 1.8 0 0 1-2.3-2.4l.3-.5a1.8 1.8 0 0 0-1-2.5l-.6-.2a1.8 1.8 0 0 1 0-3.3l.6-.2a1.8 1.8 0 0 0 1-2.5l-.3-.5a1.8 1.8 0 0 1 2.3-2.4l.6.2a1.8 1.8 0 0 0 2.5-1z" />
    <circle cx="12" cy="12.4" r="2.8" />
  </svg>
);

export const TrashIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    <path d="M6 7v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7" />
  </svg>
);

/** The script's own words */
export const ScriptIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M4 7h16M4 12h16M4 17h10" />
  </svg>
);

/** What the presenter said: a speaking mouth, seen from the side */
export const SpeechIcon = (p: P) => (
  <svg {...base(p)}>
    <path d="M6 2c.6 3 5.5 4.6 5.5 6.3 0 1.5-1.7 1-1.7 2.3 0 1 .4 1.4-.8 1.7l-4.5 1c1.2 2.6 2.5 3.9 4 4.4 1 .4.8 1 .6 1.8-.4 1.5-1.6 2.2-4.1 2" />
    <path d="M16 11.5a5.5 5.5 0 0 1 0 7M19.3 9a9.5 9.5 0 0 1 0 12" />
  </svg>
);
