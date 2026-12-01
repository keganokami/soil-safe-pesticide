import type { IndexEntry } from "../domain/published";
import { SEASONS, isUsable, type Season } from "../domain/verdict";

/** トップの「今の時期」欄に並べる最大件数 */
export const SEASONAL_MAX = 8;

export type SeasonalPick = { entry: IndexEntry; note: string; yearRound: boolean };

/** 5つの季節すべてがおすすめ（通年） */
export const isYearRound = (entry: IndexEntry): boolean => SEASONS.every((s) => (entry.seasons ?? []).some((x) => x.season === s));

/**
 * その季節に使われる資材のうち、使用OK・条件付きOKのものだけを最大 max 件返す（その季節の一言つき）。
 * 通年おすすめのものを先に、それ以外は一覧の並びのまま。使用NG・判定不能は通年でも出さない
 */
export function seasonalPicks(index: readonly IndexEntry[], season: Season, max: number = SEASONAL_MAX): SeasonalPick[] {
  const picks: SeasonalPick[] = [];
  for (const entry of index) {
    if (!isUsable(entry.verdict)) continue;
    const hit = (entry.seasons ?? []).find((s) => s.season === season);
    if (hit) picks.push({ entry, note: hit.note, yearRound: isYearRound(entry) });
  }
  return [...picks.filter((p) => p.yearRound), ...picks.filter((p) => !p.yearRound)].slice(0, max);
}
