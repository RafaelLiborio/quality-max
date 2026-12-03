"use client";

import React from "react";
import { getHighlightSegments } from "@/lib/utils";

interface HighlightTextProps {
  text: string;
  query?: string | null;
}

export function HighlightText({ text, query }: HighlightTextProps) {
  if (!query?.trim()) return <>{text}</>;
  const segments = getHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.matched ? (
          <mark
            key={idx}
            className="rounded-xs bg-blue-200/90 px-0.5 font-semibold text-[#003B7A] dark:bg-blue-500/35 dark:text-blue-100"
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
}
