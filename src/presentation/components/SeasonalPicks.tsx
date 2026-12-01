"use client";

import { useEffect, useState } from "react";
import type { IndexEntry } from "@/domain/published";
import { SEASON_MONTH_LABEL, seasonOf } from "@/domain/season";
import type { Season } from "@/domain/verdict";
import { seasonalPicks } from "../seasonal";
import { VerdictChip } from "./verdict-style";
import { ChevronRight, CloudRain, Flower, Leaf, Snowflake, Sun } from "./icons";

const SEASON_ICON: Record<Season, (p: { className?: string }) => React.ReactElement> = {
  春: Flower, 梅雨前: CloudRain, 夏: Sun, 秋: Leaf, 冬: Snowflake,
};

/**
 * 今の時期の欄。静的書き出しなので、月はブラウザで決める。
 * 下の一覧と区別できるよう色付きのパネルにし、各行は 商品名・判定・季節の一言 だけにする。該当が無ければ欄ごと出さない
 */
export function SeasonalPicks({ index, onOpen }: { index: IndexEntry[]; onOpen: (id: string) => void }) {
  const [month, setMonth] = useState<number | null>(null);
  useEffect(() => setMonth(new Date().getMonth() + 1), []);
  if (month === null) return null;
  const season = seasonOf(month);
  const picks = seasonalPicks(index, season);
  if (picks.length === 0) return null;
  const Icon = SEASON_ICON[season];
  return (
    <section className="mt-6 rounded-3xl border border-primary/20 bg-ok-soft/60 p-4" aria-labelledby="seasonal-title">
      <h2 id="seasonal-title" className="flex items-center gap-2 text-xl font-bold text-primary-strong">
        <Icon className="h-6 w-6 shrink-0 text-primary" />
        {season}（{SEASON_MONTH_LABEL[season]}）のおすすめ
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">判定済みの資材のうち、この時期によく使うもの</p>
      <ul className="mt-3 space-y-1.5">
        {picks.map(({ entry: e, note, yearRound }) => (
          <li key={e.id}>
            <a
              href={`?id=${encodeURIComponent(e.id)}`}
              onClick={(ev) => {
                ev.preventDefault();
                onOpen(e.id);
              }}
              className="flex min-h-12 items-center gap-2 rounded-xl bg-white px-3 py-2 transition-colors duration-200 hover:bg-white/70 active:bg-white/60"
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-bold break-words">{e.name}</span>
                <span className="flex min-w-0 items-center gap-1.5">
                  {yearRound && <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-bold text-primary-strong">通年</span>}
                  {note && <span className="min-w-0 truncate text-xs text-muted">{note}</span>}
                </span>
              </span>
              <VerdictChip verdict={e.verdict} />
              <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
