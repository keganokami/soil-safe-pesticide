import type { IndexEntry } from "../domain/published";

// ひらがな→カタカナ（「ろはぴ」でも「ロハピ」に当たるように）
const kata = (s: string) => s.replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60));

export const normForSearch = (s: string): string => kata(s.normalize("NFKC").toLowerCase().replace(/\s+/g, ""));

export function filterEntries(index: IndexEntry[], query: string): IndexEntry[] {
  const q = normForSearch(query);
  if (!q) return index;
  return index.filter((e) => [e.name, e.query, e.pesticideType, e.registrationNumber].some((f) => normForSearch(f).includes(q)));
}
