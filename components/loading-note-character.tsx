import { cn } from "@/lib/utils";

/**
 * Decorative loading mascot for the notes workspace. The status text lives in
 * the surrounding live region, so the illustration stays hidden from assistive
 * technology.
 */
export function LoadingNoteCharacter({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      aria-hidden="true"
      focusable="false"
      className={cn("note-buddy size-28 sm:size-32", className)}
    >
      <g className="note-buddy-stack" opacity="0.55">
        <rect
          x="25"
          y="25"
          width="66"
          height="76"
          rx="9"
          className="fill-muted stroke-border"
          strokeWidth="2"
          transform="rotate(-7 58 63)"
        />
        <rect
          x="31"
          y="21"
          width="66"
          height="76"
          rx="9"
          className="fill-card stroke-border"
          strokeWidth="2"
          transform="rotate(6 64 59)"
        />
      </g>

      <g className="note-buddy-sheet">
        <rect
          x="27"
          y="17"
          width="66"
          height="80"
          rx="11"
          className="fill-card stroke-border"
          strokeWidth="2"
        />
        <path
          d="M78 17v13a4 4 0 0 0 4 4h11"
          className="fill-muted stroke-border"
          strokeWidth="2"
        />
        <path
          d="M78 17v13a4 4 0 0 0 4 4h11"
          className="fill-none stroke-border"
          strokeWidth="2"
        />

        <circle cx="42" cy="58" r="3" className="fill-surface-accent opacity-30" />
        <circle cx="77" cy="58" r="3" className="fill-surface-accent opacity-30" />

        <g className="note-buddy-face">
          <circle cx="49" cy="48" r="3.25" className="note-buddy-eye fill-foreground" />
          <circle cx="70" cy="48" r="3.25" className="note-buddy-eye fill-foreground" />
          <path
            d="M51 60c3.5 4 11.5 4 15 0"
            className="fill-none stroke-foreground"
            strokeLinecap="round"
            strokeWidth="2.5"
          />
        </g>

        <g className="note-buddy-lines" strokeLinecap="round">
          <path
            d="M39 72h32"
            className="note-buddy-line stroke-muted-foreground"
            strokeWidth="3"
          />
          <path
            d="M39 80h22"
            className="note-buddy-line note-buddy-line--delayed stroke-muted-foreground"
            strokeWidth="3"
          />
        </g>

        <g className="note-buddy-pencil">
          <path
            d="M87 78 74 91l-6 2 2-6 13-13a3 3 0 0 1 4 4Z"
            className="fill-surface-accent"
          />
          <path d="m68 93 2-6 4 4Z" className="fill-foreground" />
        </g>
      </g>
    </svg>
  );
}
