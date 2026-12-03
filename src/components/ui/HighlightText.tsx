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
            className="rounded-xs bg-amber-200/95 px-0.5 font-semibold text-slate-950 dark:bg-amber-400/35 dark:text-amber-100"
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
