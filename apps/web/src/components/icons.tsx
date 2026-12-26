import type { ReactNode, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

function Svg({ children, ...props }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function JacketIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M9 3 5 5 2.5 10l3 1.5L7 9v12h10V9l1.5 2.5 3-1.5L19 5l-4-2-3 2.5Z" />
      <path d="M12 5.5V21" />
    </Svg>
  );
}

export function PantsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 3h12l-1 18h-3.5L12 10l-1.5 11H7Z" />
      <path d="M6.5 6.5h11" />
    </Svg>
  );
}

export function HatIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 15C4.5 9.8 7.8 6 12 6s7.5 3.8 7.5 9" />
      <path d="M3.5 15h17v4h-17z" />
      <path d="M12 6v9" />
    </Svg>
  );
}

export function ToyIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="13.5" r="6.5" />
      <circle cx="5.8" cy="6.8" r="2.4" />
      <circle cx="18.2" cy="6.8" r="2.4" />
      <path d="M9.6 12.6h.01M14.4 12.6h.01" strokeWidth="2.4" />
      <path d="M10.2 16.2c.6.7 1.2 1 1.8 1s1.2-.3 1.8-1" />
    </Svg>
  );
}

export function UploadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M4 16v4h16v-4" />
    </Svg>
  );
}

export function SparklesIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m11 3 1.9 5.1L18 10l-5.1 1.9L11 17l-1.9-5.1L4 10l5.1-1.9Z" />
      <path d="m18.5 15 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8Z" />
    </Svg>
  );
}

export function RulerIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M3 16 16 3l5 5L8 21Z" />
      <path d="m7 12 1.8 1.8M10 9l1.8 1.8M13 6l1.8 1.8" />
    </Svg>
  );
}

export function ScissorsIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="6" cy="6.5" r="2.5" />
      <circle cx="6" cy="17.5" r="2.5" />
      <path d="M8.2 8 20 17M8.2 16 20 7" />
    </Svg>
  );
}

export function FilePdfIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 2.5h8l5 5v14H6Z" />
      <path d="M14 2.5v5h5" />
      <path d="M9 13h6M9 16.5h6M9 20h4" />
    </Svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </Svg>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 12h16M13 5l7 7-7 7" />
    </Svg>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 12H4M11 5l-7 7 7 7" />
    </Svg>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5" />
    </Svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

export function LogoutIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9" />
    </Svg>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 11a8 8 0 0 0-14.3-4.2L4 8.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.2L20 15.5M20 20v-4.5h-4.5" />
    </Svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />
    </Svg>
  );
}

export function ExternalIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5" />
    </Svg>
  );
}

export function InfoIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5.5M12 7.6h.01" strokeWidth="2.2" />
    </Svg>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 3.5 2.8 19.5h18.4Z" />
      <path d="M12 9.5v4.5M12 16.8h.01" strokeWidth="2.2" />
    </Svg>
  );
}

export function NeedleIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 4 6.5 17.5M20 4l-4.5.2M20 4l-.2 4.5" />
      <path d="M15.5 8.5c-3.2-1.2-5.6.6-5 3.2" />
      <circle cx="16.6" cy="7.4" r="1" />
    </Svg>
  );
}

export function CameraIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4 8h3l1.5-2.5h7L17 8h3v11H4Z" />
      <circle cx="12" cy="13.2" r="3.2" />
    </Svg>
  );
}
