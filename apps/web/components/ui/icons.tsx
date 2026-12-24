import type { ComponentProps } from "react";

// Stroke icons from the design (24px grid, drawn at the size given). The design draws its own at 19px, stroke 1.9.
function Icon({
  size = 20,
  children,
  ...props
}: ComponentProps<"svg"> & { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function BrandIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon {...props}>
      <rect x="4" y="3" width="16" height="14" rx="2" />
      <path d="M4 11h16" />
      <path d="M8 17v3" />
      <path d="M16 17v3" />
    </Icon>
  );
}

export function MenuIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <path d="M4 6h16" />
      <path d="M4 12h16" />
      <path d="M4 18h16" />
    </Icon>
  );
}

export function ChevronIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <path d="M6 9l6 6 6-6" />
    </Icon>
  );
}

// Two chevrons pointing left; turn it for the right.
export function ChevronsLeftIcon(
  props: ComponentProps<"svg"> & { size?: number },
) {
  return (
    <Icon size={18} {...props}>
      <path d="M11 17l-5-5 5-5" />
      <path d="M18 17l-5-5 5-5" />
    </Icon>
  );
}

export function DownloadIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />
    </Icon>
  );
}

export function CloseIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </Icon>
  );
}

export function AlertIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={16} {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v5" />
      <path d="M12 16h.01" />
    </Icon>
  );
}

export function OfflineIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={18} {...props}>
      <path d="M2 2l20 20" />
      <path d="M8.5 16.5a5 5 0 0 1 7 0" />
      <path d="M5 12.5a10 10 0 0 1 5-2.7" />
      <path d="M19 12.5a10 10 0 0 0-3-2.1" />
      <path d="M12 20h.01" />
    </Icon>
  );
}

export function EyeIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </Icon>
  );
}

export function EyeOffIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <path d="M9.9 5.2A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.2" />
      <path d="M6.6 6.6A17.4 17.4 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
      <path d="M2 2l20 20" />
    </Icon>
  );
}

export function MoreIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </Icon>
  );
}

export function PenIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M14 6l4 4" />
    </Icon>
  );
}

export function ReturnIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h11a5 5 0 0 1 0 10h-3" />
    </Icon>
  );
}

export function TickIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <path d="M5 12.5l4.5 4.5L19 7" />
    </Icon>
  );
}

export function ClockIcon(props: ComponentProps<"svg"> & { size?: number }) {
  return (
    <Icon size={19} strokeWidth="1.9" {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Icon>
  );
}
