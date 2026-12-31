const base = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const CheckIcon = () => (
  <svg viewBox="0 0 24 24" {...base} strokeWidth="3.5">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);
export const CloseIcon = () => (
  <svg viewBox="0 0 24 24" {...base} strokeWidth="2.5">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
export const PencilIcon = () => (
  <svg viewBox="0 0 24 24" {...base} strokeWidth="2.5" aria-hidden="true">
    <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z" />
  </svg>
);
export const InstallIcon = () => (
  <svg viewBox="0 0 24 24" {...base} strokeWidth="2.5" aria-hidden="true">
    <path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14" />
  </svg>
);
export const ShareIcon = () => (
  <svg viewBox="0 0 24 24" {...base} strokeWidth="2" aria-label="Share">
    <path d="M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2" />
  </svg>
);
export const PlusIcon = () => (
  <svg viewBox="0 0 24 24" {...base} strokeWidth="3">
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const MicIcon = () => (
  <svg viewBox="0 0 24 24" {...base} strokeWidth="2.5">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
  </svg>
);
export const StopIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <rect x="6.5" y="6.5" width="11" height="11" rx="2.5" />
  </svg>
);
export const ChevronIcon = () => (
  <svg viewBox="0 0 24 24" {...base} strokeWidth="3">
    <path d="M7 10l5 5 5-5" />
  </svg>
);
export const BagIcon = () => (
  <svg viewBox="0 0 96 96" {...base} strokeWidth="4">
    <path d="M24 34h48l-4 44a6 6 0 0 1-6 5.5H34a6 6 0 0 1-6-5.5z" fill="currentColor" fillOpacity=".1" />
    <path d="M36 34v-6a12 12 0 0 1 24 0v6" />
    <path d="M42 58l5 5 9-10" />
  </svg>
);
