import type React from "react";
import type { SVGProps } from "react";

// The edge by edge badge: one circle, two brands, a jagged edge, a crown for the winner.
export function Badge({ size = 120, split = 0, ...rest }: { size?: number; split?: number } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" aria-hidden="true" {...rest}>
      <g style={{ transform: `translateX(${-split}px)`, transition: "transform .25s" }}>
        <path d="M100 30 A80 80 0 0 0 100 190 L88 166 L106 142 L88 118 L106 94 L88 70 L106 46 Z" fill="#0D0F12" />
        <circle cx="60" cy="110" r="10" fill="#fff" />
      </g>
      <g style={{ transform: `translateX(${split}px)`, transition: "transform .25s" }}>
        <path d="M100 30 A80 80 0 0 1 100 190 L88 166 L106 142 L88 118 L106 94 L88 70 L106 46 Z" fill="#D7192F" />
        <circle cx="140" cy="110" r="10" fill="#fff" />
      </g>
      <path d="M72 27 L80 8 L100 20 L120 8 L128 27 Z" fill="#F28C1B" />
    </svg>
  );
}

export function JammieBadge({ href, onClick }: { href: string; onClick?: React.MouseEventHandler<HTMLAnchorElement> }) {
  return (
    <a
      href={href}
      onClick={onClick}
      className="press inline-flex items-center gap-2 rounded-full border border-ink/10 bg-white px-3 py-1.5 text-[12px] font-semibold text-ink shadow-sm"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="https://design.jammie.ai/assets/logo/mark-lid.svg" alt="" width={18} height={18} className="h-[18px] w-[18px]" />
      made with jammie
    </a>
  );
}
