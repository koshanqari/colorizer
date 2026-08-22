import type { SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 18, children, ...rest }: P) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.3}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const IconWand = (p: P) => (
  <Svg {...p}>
    <path d="M4 20 14.5 9.5" />
    <path d="m14 4 1 2.4 2.4 1L15 8.4 14 10.8 13 8.4 10.6 7.4 13 6.4Z" />
    <path d="M19.2 11.6l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6Z" />
    <path d="M8 3.2l.4 1 1 .4-1 .4-.4 1-.4-1-1-.4 1-.4Z" />
  </Svg>
);

export const IconBrush = (p: P) => (
  <Svg {...p}>
    <path d="M9.5 14.5 19 5a1.8 1.8 0 0 0-2.5-2.5L7 12" />
    <path d="M9.6 14.4a2.6 2.6 0 0 0-3.7 0c-1.1 1.1-.6 2.6-1.4 3.5-.5.6-1.2.8-1.5.9 1 1.1 2.4 1.7 3.9 1.7 2.3 0 4.1-1.6 4.1-3.7a2.6 2.6 0 0 0-1.4-2.4Z" />
  </Svg>
);

export const IconEraser = (p: P) => (
  <Svg {...p}>
    <path d="M8.6 20H20" />
    <path d="m13.2 3.6 7.2 7.2a1.6 1.6 0 0 1 0 2.3l-6.1 6.1a1.6 1.6 0 0 1-2.3 0l-7.2-7.2a1.6 1.6 0 0 1 0-2.3l6.1-6.1a1.6 1.6 0 0 1 2.3 0Z" />
    <path d="m8.2 8.6 7.2 7.2" />
  </Svg>
);

export const IconHand = (p: P) => (
  <Svg {...p}>
    <path d="M9 11V4.8a1.3 1.3 0 0 1 2.6 0V11" />
    <path d="M11.6 10.6V3.9a1.3 1.3 0 0 1 2.6 0v6.7" />
    <path d="M14.2 11V5.9a1.3 1.3 0 0 1 2.6 0v7.6" />
    <path d="M6.4 12.6V9.4a1.3 1.3 0 0 1 2.6 0V15" />
    <path d="M16.8 10.9a1.3 1.3 0 0 1 2.6 0v3.4c0 3.7-2.6 6.5-6.2 6.5-2 0-3.5-.7-4.8-2.2l-3-3.6a1.3 1.3 0 0 1 2-1.7l1.6 1.7" />
  </Svg>
);

export const IconDropper = (p: P) => (
  <Svg {...p}>
    <path d="m18.4 3.5 2.1 2.1a1.7 1.7 0 0 1 0 2.4l-1.4 1.4-4.5-4.5 1.4-1.4a1.7 1.7 0 0 1 2.4 0Z" />
    <path d="m14.6 4.9-9.2 9.2-1.1 4.4a.7.7 0 0 0 .9.9l4.4-1.1 9.2-9.2" />
  </Svg>
);

export const IconUndo = (p: P) => (
  <Svg {...p}>
    <path d="M3.5 8h9.2a5.8 5.8 0 0 1 0 11.6H7" />
    <path d="m7.2 3.8-3.7 4.2 3.7 4.2" />
  </Svg>
);

export const IconRedo = (p: P) => (
  <Svg {...p}>
    <path d="M20.5 8h-9.2a5.8 5.8 0 0 0 0 11.6H17" />
    <path d="m16.8 3.8 3.7 4.2-3.7 4.2" />
  </Svg>
);

export const IconTrash = (p: P) => (
  <Svg {...p}>
    <path d="M4 6.5h16" />
    <path d="M9.5 6.5V4.8A1.3 1.3 0 0 1 10.8 3.5h2.4a1.3 1.3 0 0 1 1.3 1.3v1.7" />
    <path d="M6.2 6.5 7 19.2A1.6 1.6 0 0 0 8.6 20.7h6.8A1.6 1.6 0 0 0 17 19.2l.8-12.7" />
    <path d="M10.4 10v6.6M13.6 10v6.6" />
  </Svg>
);

export const IconEye = (p: P) => (
  <Svg {...p}>
    <path d="M2.4 12S5.9 5.6 12 5.6 21.6 12 21.6 12 18.1 18.4 12 18.4 2.4 12 2.4 12Z" />
    <circle cx="12" cy="12" r="2.9" />
  </Svg>
);

export const IconEyeOff = (p: P) => (
  <Svg {...p}>
    <path d="M9.6 5.9A8.9 8.9 0 0 1 12 5.6c6.1 0 9.6 6.4 9.6 6.4a17 17 0 0 1-2.6 3.5" />
    <path d="M6.2 7.4A16.6 16.6 0 0 0 2.4 12s3.5 6.4 9.6 6.4a9.4 9.4 0 0 0 4-.9" />
    <path d="M10 10a2.9 2.9 0 0 0 4 4" />
    <path d="m3.4 3.4 17.2 17.2" />
  </Svg>
);

export const IconDownload = (p: P) => (
  <Svg {...p}>
    <path d="M12 3.6v11.2" />
    <path d="m7.6 10.6 4.4 4.4 4.4-4.4" />
    <path d="M4 17.4v1.6a1.6 1.6 0 0 0 1.6 1.6h12.8a1.6 1.6 0 0 0 1.6-1.6v-1.6" />
  </Svg>
);

export const IconUpload = (p: P) => (
  <Svg {...p}>
    <path d="M12 15.6V4.4" />
    <path d="m7.6 8.6 4.4-4.4 4.4 4.4" />
    <path d="M4 16.4v2.6a1.6 1.6 0 0 0 1.6 1.6h12.8a1.6 1.6 0 0 0 1.6-1.6v-2.6" />
  </Svg>
);

export const IconSplit = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4.5" width="18" height="15" rx="1.6" />
    <path d="M12 4.5v15" />
    <path d="M8.4 12H5.6M7 10.4 5.4 12 7 13.6" />
    <path d="M15.6 12h2.8M17 10.4 18.6 12 17 13.6" />
  </Svg>
);

export const IconGrid = (p: P) => (
  <Svg {...p}>
    <rect x="3" y="4.5" width="18" height="15" rx="1.6" />
    <path d="M12 4.5v15" />
  </Svg>
);

export const IconFit = (p: P) => (
  <Svg {...p}>
    <path d="M4 9V5.6A1.6 1.6 0 0 1 5.6 4H9" />
    <path d="M15 4h3.4A1.6 1.6 0 0 1 20 5.6V9" />
    <path d="M20 15v3.4a1.6 1.6 0 0 1-1.6 1.6H15" />
    <path d="M9 20H5.6A1.6 1.6 0 0 1 4 18.4V15" />
  </Svg>
);

export const IconPlus = (p: P) => (
  <Svg {...p}>
    <path d="M12 5.5v13M5.5 12h13" />
  </Svg>
);

export const IconMinus = (p: P) => (
  <Svg {...p}>
    <path d="M5.5 12h13" />
  </Svg>
);

export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="m4.8 12.6 4.6 4.6L19.2 7.4" />
  </Svg>
);

export const IconX = (p: P) => (
  <Svg {...p}>
    <path d="M5.6 5.6 18.4 18.4M18.4 5.6 5.6 18.4" />
  </Svg>
);

export const IconRefresh = (p: P) => (
  <Svg {...p}>
    <path d="M20 11.4A8 8 0 0 0 6.3 6.6L4 9" />
    <path d="M4 4.4V9h4.6" />
    <path d="M4 12.6A8 8 0 0 0 17.7 17.4L20 15" />
    <path d="M20 19.6V15h-4.6" />
  </Svg>
);

export const IconLayers = (p: P) => (
  <Svg {...p}>
    <path d="m12 3.4 8.6 4.6L12 12.6 3.4 8Z" />
    <path d="m3.4 12.4 8.6 4.6 8.6-4.6" />
    <path d="m3.4 16.8 8.6 4.6 8.6-4.6" />
  </Svg>
);

export const IconSparkle = (p: P) => (
  <Svg {...p}>
    <path d="M12 3.2 13.7 9l5.8 1.7-5.8 1.7L12 18.2l-1.7-5.8L4.5 10.7 10.3 9Z" />
    <path d="M18.6 3.2l.6 1.7 1.7.6-1.7.6-.6 1.7-.6-1.7-1.7-.6 1.7-.6Z" />
  </Svg>
);
