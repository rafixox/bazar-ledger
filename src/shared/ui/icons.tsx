import type { ReactNode } from "react";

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

export function LogoMark({ size = 30 }: { size?: number | undefined }) {
  return (
    <svg viewBox="0 0 512 512" width={size} height={size} aria-hidden="true" focusable="false">
      <rect x="8" y="8" width="496" height="496" rx="64" fill="#14532d" />
      <g stroke="#f7f3e3" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M118 158 H394" />
        <path d="M256 128 V384" />
        <path d="M118 158 L82 244 M118 158 L154 244" />
        <path d="M394 158 L358 244 M394 158 L430 244" />
      </g>
      <circle cx="256" cy="112" r="22" fill="#e8a33d" />
      <path d="M62 244 H174 A56 56 0 0 1 62 244 Z" fill="#e8a33d" />
      <path d="M338 244 H450 A56 56 0 0 1 338 244 Z" fill="#e8a33d" />
      <path
        d="M92 396 C146 370 208 370 256 396 C304 370 366 370 420 396 V448 C366 422 304 422 256 448 C208 422 146 422 92 448 Z"
        fill="#f7f3e3"
      />
      <path d="M214 384 H298" stroke="#e8a33d" strokeWidth="20" strokeLinecap="round" />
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
