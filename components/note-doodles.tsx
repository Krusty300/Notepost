type DoodleProps = {
  className?: string;
};

export function PencilDoodle({ className }: DoodleProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path
        d="M13 34l-2 8 8-2 21-21-6-6z"
        fill="currentColor"
        opacity="0.18"
      />
      <path
        d="M13 34l-2 8 8-2 21-21-6-6zM34 10l6 6M31 13l6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d="M11 42l3-8M16 37l3 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ClippedNoteDoodle({ className }: DoodleProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="9" y="13" width="30" height="28" rx="4" fill="currentColor" opacity="0.16" />
      <rect
        x="9"
        y="13"
        width="30"
        height="28"
        rx="4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
      />
      <path
        d="M15 23h18M15 29h14M15 35h9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M31 9v8a3 3 0 0 1-6 0v-6a1.5 1.5 0 0 0-3 0v6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function NotebookDoodle({ className }: DoodleProps) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <rect x="12" y="8" width="26" height="34" rx="3" fill="currentColor" opacity="0.16" />
      <rect
        x="12"
        y="8"
        width="26"
        height="34"
        rx="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
      />
      <path
        d="M18 8v34M23 18h10M23 24h10M23 30h7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M31 8v10l3-2 3 2V8"
        fill="currentColor"
        opacity="0.5"
      />
    </svg>
  );
}
