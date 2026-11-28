import type { IndexEntry } from "../domain/published";
import { toKatakana } from "../domain/text";

export const normForSearch = (s: string): string => toKatakana(s.normalize("NFKC").toLowerCase().replace(/\s+/g, ""));

export function filterEntries(index: IndexEntry[], query: string): IndexEntry[] {
  const q = normForSearch(query);
  if (!q) return index;
  return index.filter((e) => [e.name, e.query, e.pesticideType, e.registrationNumber].some((f) => normForSearch(f).includes(q)));
}
