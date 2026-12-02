"use client";

interface ClipDeckLogoProps {
  size?: "sm" | "md";
}

/**
 * Custom geometric ClipDeck mark: dual layered cinema frames forming a sharp play prism
 * inside a glossy Argon-gradient squircle.
 */
export function ClipDeckLogo({ size = "sm" }: ClipDeckLogoProps) {
  const dim = size === "md" ? "h-9 w-9 rounded-xl" : "h-8 w-8 rounded-lg";
  const svgDim = size === "md" ? "h-5 w-5" : "h-[18px] w-[18px]";

  return (
    <span
      className={`brand-gradient-tile relative inline-flex shrink-0 items-center justify-center overflow-hidden ${dim}`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        aria-hidden="true"
        className={`${svgDim} text-cta-ink`}
      >
        <rect
          x="3"
          y="4.5"
          width="13.5"
          height="15"
          rx="3"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeOpacity="0.45"
        />
        <rect
          x="6.5"
          y="4.5"
          width="14.5"
          height="15"
          rx="3"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <path
          d="M11.75 9.15L16.35 12L11.75 14.85V9.15Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}
