// おすすめの時期（第9版）: 季節と月の対応、正規化、使用NGでの空にする処理。純粋関数のみ。
import { SEASONS, SEASON_NOTE_MAX, isUsable, type Season, type SeasonNote, type Verdict } from "./verdict";

/** 季節ごとの月（重ならない）。冬は年をまたぐ */
export const SEASON_MONTHS: Record<Season, readonly number[]> = {
  春: [3, 4],
  梅雨前: [5, 6],
  夏: [7, 8],
  秋: [9, 10, 11],
  冬: [12, 1, 2],
};

/** 見出し用の月の範囲 */
export const SEASON_MONTH_LABEL: Record<Season, string> = {
  春: "3〜4月", 梅雨前: "5〜6月", 夏: "7〜8月", 秋: "9〜11月", 冬: "12〜2月",
};

/** 月（1〜12）から季節を決める */
export function seasonOf(month: number): Season {
  if (!Number.isInteger(month) || month < 1 || month > 12) throw new RangeError(`月が不正です: ${month}`);
  return SEASONS.find((s) => SEASON_MONTHS[s].includes(month)) as Season;
}

/** 季節ごとの一言を整える: 重複する季節は先に書かれたものを残し、SEASONS の順に並べ、一言は1行・最大60字にする */
export function normalizeSeasons(list: readonly SeasonNote[]): SeasonNote[] {
  const first = new Map<Season, string>();
  for (const x of list) {
    if (!first.has(x.season)) first.set(x.season, x.note.replace(/\s+/g, " ").trim().slice(0, SEASON_NOTE_MAX));
  }
  return SEASONS.filter((s) => first.has(s)).map((s) => ({ season: s, note: first.get(s) as string }));
}

/** 使用NG・判定不能では seasons を空にし、それ以外は正規化する。古いデータ（seasons なし）は変えない */
export function finalizeSeasons(v: Verdict): Verdict {
  if (v.seasons === undefined) return v;
  return { ...v, seasons: isUsable(v.verdict) ? normalizeSeasons(v.seasons) : [] };
}
