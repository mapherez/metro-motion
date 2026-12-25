import type { LineName } from "@metro/shared-types";

// Only the length varies. Rotation and the hit target belong to the parent.
export function TrainGlyph({ line, size }: { line: LineName; size: number }) {
  return (
    <svg
      className="train-glyph"
      data-line={line}
      aria-hidden="true"
      x={-size / 2}
      y={-size / 4}
      width={size}
      height={size / 2}
      viewBox="0 0 32 16"
      preserveAspectRatio="xMidYMid meet"
    >
      <rect
        x=".6"
        y=".6"
        width="30.8"
        height="14.8"
        rx="6"
        fill="var(--car)"
        stroke="var(--edge-car)"
        strokeWidth="1.2"
      />
      <rect x="4" y="4" width="15.6" height="8" rx="2.7" fill="var(--glass)" />
      <path
        d="m23 4.8 3.2 3.2-3.2 3.2"
        fill="none"
        stroke="var(--glass)"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.2"
      />
    </svg>
  );
}
