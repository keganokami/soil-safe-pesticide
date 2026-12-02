import type { IndexEntry } from "../domain/published";
import { PURPOSE_LABEL, PURPOSE_SEARCH_WORDS, purposesOf } from "../domain/purpose";
import { toKatakana } from "../domain/text";

/**
 * 検索用にそろえる: NFKC・大文字小文字・ひらがな→カタカナ。
 * 空白・長音「ー」・ハイフン類・中黒・括弧などの記号は無視する（「ロハピ」「ろはぴー」「ロ・ハ・ピ」を同じに扱う）
 */
export const normForSearch = (s: string): string => toKatakana(s.normalize("NFKC").toLowerCase()).replace(/[\s\p{P}\p{S}\p{Z}ー]/gu, "");

/** 検索語を空白で分け（全角空白も）、それぞれをそろえる。記号だけの語は捨てる */
export function searchTokens(query: string): string[] {
  return query
    .normalize("NFKC")
    .split(/\s+/)
    .map(normForSearch)
    .filter(Boolean);
}

/** 一致の強さ（小さいほど上）: 商品名と同じ → 商品名の前方一致 → 商品名の一部 → それ以外（成分・作物・病害虫・用途など） */
export const MATCH_TIER = { exact: 0, prefix: 1, name: 2, other: 3 } as const;

type Prepared = { entry: IndexEntry; names: string[]; others: string[] };

function prepare(e: IndexEntry): Prepared {
  const purposeWords = purposesOf(e).flatMap((p) => [PURPOSE_LABEL[p], ...PURPOSE_SEARCH_WORDS[p]]);
  return {
    entry: e,
    names: [e.name, e.query].map(normForSearch).filter(Boolean),
    others: [e.pesticideType, e.registrationNumber, e.materialType ?? "", ...(e.keywords ?? []), ...purposeWords].map(normForSearch).filter(Boolean),
  };
}

/** 検索語1つに対する一致の強さ。当たらなければ null */
function tierOf(p: Prepared, token: string): number | null {
  if (p.names.some((n) => n === token)) return MATCH_TIER.exact;
  if (p.names.some((n) => n.startsWith(token))) return MATCH_TIER.prefix;
  if (p.names.some((n) => n.includes(token))) return MATCH_TIER.name;
  if (p.others.some((o) => o.includes(token))) return MATCH_TIER.other;
  return null;
}

export type SearchHit = { entry: IndexEntry; tier: number };

/**
 * 複数語はすべてに当たるものだけ（AND）。tier は語ごとの一致の強さのうち最も弱いもの。
 * 検索語が無いときは全件を tier 0 で返す。並びは元の順（一致の強さの並べ替えは呼び出し側）
 */
export function searchEntries(index: readonly IndexEntry[], query: string): SearchHit[] {
  const tokens = searchTokens(query);
  if (tokens.length === 0) return index.map((entry) => ({ entry, tier: 0 }));
  const hits: SearchHit[] = [];
  for (const entry of index) {
    const p = prepare(entry);
    let worst = 0;
    let all = true;
    for (const t of tokens) {
      const tier = tierOf(p, t);
      if (tier === null) {
        all = false;
        break;
      }
      worst = Math.max(worst, tier);
    }
    if (all) hits.push({ entry, tier: worst });
  }
  return hits;
}

/** 検索に当たる商品を、一致の強いものから（同じ強さは元の順）返す */
export function filterEntries(index: IndexEntry[], query: string): IndexEntry[] {
  return searchEntries(index, query)
    .map((h, i) => ({ ...h, i }))
    .sort((a, b) => a.tier - b.tier || a.i - b.i)
    .map((h) => h.entry);
}

/** 入力が判定済みの商品名と（表記ゆれを除いて）完全に一致するとき、その行を返す */
export function findExactEntry(index: IndexEntry[], query: string): IndexEntry | null {
  const q = normForSearch(query);
  if (!q) return null;
  return index.find((e) => normForSearch(e.name) === q || normForSearch(e.query) === q) ?? null;
}
