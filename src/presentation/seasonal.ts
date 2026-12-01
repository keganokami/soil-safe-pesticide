import type { IndexEntry } from "../domain/published";
import { isUsable, type Season } from "../domain/verdict";

/** トップの「今の時期」欄に並べる最大件数 */
export const SEASONAL_MAX = 8;

/** その季節に使われる資材のうち、使用OK・条件付きOKのものだけを、一覧の並びのまま最大 max 件返す */
export function seasonalPicks(index: readonly IndexEntry[], season: Season, max: number = SEASONAL_MAX): IndexEntry[] {
  return index.filter((e) => isUsable(e.verdict) && (e.seasons ?? []).includes(season)).slice(0, max);
}
