"use client";

import { useEffect, useState } from "react";
import { entryCategoryOf } from "@/domain/display";
import type { IndexEntry } from "@/domain/published";
import { seasonOf } from "@/domain/season";
import { seasonalPicks } from "../seasonal";
import { MaterialBadge } from "./MaterialBadge";
import { VerdictChip } from "./verdict-style";
import { ChevronRight } from "./icons";

/**
 * 今の時期（○月・季節名）に使われる資材。静的書き出しなので、月はブラウザで決める。
 * 該当が無ければ欄ごと出さない。主役は検索と判定なので控えめに
 */
export function SeasonalPicks({ index, onOpen }: { index: IndexEntry[]; onOpen: (id: string) => void }) {
  const [month, setMonth] = useState<number | null>(null);
  useEffect(() => setMonth(new Date().getMonth() + 1), []);
  if (month === null) return null;
  const season = seasonOf(month);
  const picks = seasonalPicks(index, season);
  if (picks.length === 0) return null;
  return (
    <section className="mt-8" aria-labelledby="seasonal-title">
      <h2 id="seasonal-title" className="text-sm font-bold">
        今の時期（{month}月・{season}）に使われる資材
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        判定済みの資材のうち、今の時期によく使われるものです。使う前に結果ページの「必ず守ること」を確認してください
      </p>
      <ul className="mt-2 space-y-2">
        {picks.map((e) => (
          <li key={e.id}>
            <a
              href={`?id=${encodeURIComponent(e.id)}`}
              onClick={(ev) => {
                ev.preventDefault();
                onOpen(e.id);
              }}
              className="flex min-h-16 items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 transition-colors duration-200 hover:border-primary/40 active:bg-ok-soft/40"
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-bold break-words">{e.name}</span>
                <span className="mt-1 flex flex-wrap items-center gap-1.5">
                  <MaterialBadge category={entryCategoryOf(e)} registrationNumber={e.registrationNumber} materialType={e.materialType} />
                  <span className="min-w-0 truncate text-xs text-muted">{e.pesticideType}</span>
                </span>
              </span>
              <VerdictChip verdict={e.verdict} />
              <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
