"use client";

import { useId } from "react";
import { SAVEVH_EMBLEM_PATH } from "@/lib/brand";

export function SaveVideoHubLogo({
  className = "h-8 w-8",
}: {
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const gradId = `svh-emblem-${uid}`;

  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="20"
          y1="20"
          x2="82"
          y2="78"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <path d={SAVEVH_EMBLEM_PATH} fill={`url(#${gradId})`} />
    </svg>
  );
}
