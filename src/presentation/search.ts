import type { IndexEntry } from "../domain/published";
import { toKatakana } from "../domain/text";

export const normForSearch = (s: string): string => toKatakana(s.normalize("NFKC").toLowerCase().replace(/\s+/g, ""));

export function filterEntries(index: IndexEntry[], query: string): IndexEntry[] {
  const q = normForSearch(query);
  if (!q) return index;
  return index.filter((e) => [e.name, e.query, e.pesticideType, e.registrationNumber].some((f) => normForSearch(f).includes(q)));
}

/** 入力が判定済みの商品名と（表記ゆれを除いて）完全に一致するとき、その行を返す */
export function findExactEntry(index: IndexEntry[], query: string): IndexEntry | null {
  const q = normForSearch(query);
  if (!q) return null;
  return index.find((e) => normForSearch(e.name) === q || normForSearch(e.query) === q) ?? null;
}
