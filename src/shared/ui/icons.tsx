import type { ReactNode } from "react";

/*
Icon rules (one set, hand drawn, no emoji, no mixed libraries):
- 24 viewBox, 1.8 stroke, round caps and joins, currentColor only.
- Sizes: 14 row actions, 16 inline, 18 navigation, 22 profile kind.
- Every icon-only button also has aria-label and title text.
- Navigation and section icons always sit beside a text label when
  space allows. Icons support words, they do not replace them.
- Meaning is fixed: leaf farmer, store wholesaler, scale counter,
  wallet payments, book master data, chart reports, gear settings.
*/
function Icon({ children, size = 16 }: { children: ReactNode; size?: number | undefined }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

export function LogoMark({ size = 30, plain = false }: { size?: number | undefined; plain?: boolean | undefined }) {
  const mark = plain ? "currentColor" : "#ffffff";
  return (
    <svg viewBox="0 0 96 96" width={size} height={size} aria-hidden="true" focusable="false">
      {!plain && <rect width="96" height="96" rx="4" fill="#3e2a78" />}
      <g transform={plain ? undefined : "translate(16.8 16.8) scale(0.65)"} fill={mark}>
        <rect x="18" y="20" width="60" height="10" />
        <rect x="66" y="20" width="10" height="60" />
        <circle cx="42" cy="56" r="19" fill="none" stroke={mark} strokeWidth="10" />
      </g>
    </svg>
  );
}

export const ScaleIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M12 4v13M5 7h14M5 7l-2.5 6h5L5 7Zm14 0-2.5 6h5L19 7ZM2.5 13a2.8 2.8 0 0 0 5 0M16.5 13a2.8 2.8 0 0 0 5 0M8 20h8M12 17v3" />
  </Icon>
);

export const WalletIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M4 7a2 2 0 0 1 2-2h12v3M4 7v10a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2Z" />
    <circle cx="16.5" cy="14" r="1" fill="currentColor" stroke="none" />
  </Icon>
);

export const BookIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z" />
    <path d="M4 17a2 2 0 0 1 2-2h13M9 8h6M9 11.5h4" />
  </Icon>
);

export const ChartIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M4 4v16h16" />
    <path d="M8 16v-5M12 16V8M16 16v-8" />
  </Icon>
);

export const MaximizeIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5" />
  </Icon>
);

export const RestoreIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" />
  </Icon>
);

export const XIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);

export const ChevronLeftIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M14.5 5.5 8 12l6.5 6.5" />
  </Icon>
);

export const ChevronRightIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="m9.5 5.5 6.5 6.5-6.5 6.5" />
  </Icon>
);

export const ChevronDownIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="m5.5 9.5 6.5 6.5 6.5-6.5" />
  </Icon>
);

export const SearchIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </Icon>
);

export const CalendarIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <rect x="4" y="5.5" width="16" height="15" rx="2" />
    <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
  </Icon>
);

export const ClockIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </Icon>
);

export const CheckIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </Icon>
);

export const AlertIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M12 4 2.8 20h18.4L12 4Z" />
    <path d="M12 10v4.5" />
    <circle cx="12" cy="17.2" r="0.6" fill="currentColor" />
  </Icon>
);

export const DownloadIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M12 4v11M7 11l5 5 5-5M5 20h14" />
  </Icon>
);

export const UploadIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M12 15V4M7 8l5-5 5 5M5 20h14" />
  </Icon>
);

export const FileTextIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M7 3h7l4 4v14H7V3Z" />
    <path d="M14 3v4h4M10 12h5M10 16h5" />
  </Icon>
);

export const LeafIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M5 19C5 10 11 4.5 20 4.5c0 9-5.5 15-14.5 15" />
    <path d="M5 19c2-6 6-10 11-12.5" />
  </Icon>
);

export const StoreIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M4.5 10 6 4h12l1.5 6M4.5 10a2.6 2.6 0 0 0 5 0 2.6 2.6 0 0 0 5 0 2.6 2.6 0 0 0 5 0M5.5 13v7h13v-7M9.5 20v-4.5h5V20" />
  </Icon>
);

export const PencilIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z" />
    <path d="m14.5 6.5 3 3" />
  </Icon>
);

export const BanIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M6 6l12 12" />
  </Icon>
);

export const PlusIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);

export const MenuIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </Icon>
);

export const TrashIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" />
  </Icon>
);

export const PowerIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M12 3v8M6.3 6.5a8 8 0 1 0 11.4 0" />
  </Icon>
);

export const SettingsIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1" />
  </Icon>
);

export const ArrowUpRightIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}><path d="M6 18 18 6M9 6h9v9" /></Icon>
);
export const ArrowDownLeftIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}><path d="M18 6 6 18M15 18H6V9" /></Icon>
);
export const TagIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}><path d="M4 4h7l9 9-7 7-9-9V4Z" /><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none" /></Icon>
);
export const UsersIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}><circle cx="9" cy="8" r="3.5" /><path d="M3.5 20c.6-3.2 2.7-5 5.5-5s4.9 1.8 5.5 5M16 5.2a3.5 3.5 0 0 1 0 6.1M17.8 15.3c1.5.7 2.4 2.2 2.7 4.7" /></Icon>
);
export const BoxIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" /><path d="m4.5 7.5 7.5 4 7.5-4M12 11.5V21" /></Icon>
);
export const ShieldIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}><path d="M12 3 5 5.5v6c0 4.5 3 7.7 7 9.5 4-1.8 7-5 7-9.5v-6L12 3Z" /><path d="m9 12 2 2 4-4.5" /></Icon>
);
export const KeyboardIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M7 10h.01M11 10h.01M15 10h.01M7 14h10" /></Icon>
);
export const InfoIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5" /><circle cx="12" cy="8" r="0.7" fill="currentColor" /></Icon>
);
export const CameraIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" />
    <circle cx="12" cy="13" r="3.2" />
  </Icon>
);

export const CopyIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></Icon>
);

export const ImageIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <rect x="3.5" y="5" width="17" height="14" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m5 17 4.5-4.5 3 3L16 12l3 3" />
  </Icon>
);

export const WifiIcon = ({ size }: { size?: number | undefined }) => (
  <Icon size={size}>
    <path d="M3 9.5a13 13 0 0 1 18 0M6 13a8.5 8.5 0 0 1 12 0M9 16.4a4.2 4.2 0 0 1 6 0" />
    <circle cx="12" cy="19" r="0.8" fill="currentColor" />
  </Icon>
);
