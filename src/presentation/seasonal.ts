import type { IndexEntry } from "../domain/published";
import { isUsable, type Season } from "../domain/verdict";

/** トップの「今の時期」欄に並べる最大件数 */
export const SEASONAL_MAX = 8;

export type SeasonalPick = { entry: IndexEntry; note: string };

/** その季節に使われる資材のうち、使用OK・条件付きOKのものだけを、一覧の並びのまま最大 max 件返す（その季節の一言つき） */
export function seasonalPicks(index: readonly IndexEntry[], season: Season, max: number = SEASONAL_MAX): SeasonalPick[] {
  const picks: SeasonalPick[] = [];
  for (const entry of index) {
    if (picks.length >= max) break;
    if (!isUsable(entry.verdict)) continue;
    const hit = (entry.seasons ?? []).find((s) => s.season === season);
    if (hit) picks.push({ entry, note: hit.note });
  }
  return picks;
}
