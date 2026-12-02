// トップの一覧の状態（検索語・絞り込み・並べ替え）: 絞り込み・並べ替え・件数の数え方と、URL のクエリとの相互変換（純粋関数）
import type { IndexEntry } from "../domain/published";
import { PURPOSES, purposesOf, type Purpose } from "../domain/purpose";
import type { VerdictKind } from "../domain/verdict";
import { searchEntries } from "./search";

/** 判定の絞り込みキー（URL の v=）。判定不能は絞り込みの対象にしない（未選択のときだけ一覧に出る） */
export const VERDICT_KEYS = ["ok", "cond", "ng"] as const;
export type VerdictKey = (typeof VERDICT_KEYS)[number];
export const VERDICT_KEY_KIND: Record<VerdictKey, VerdictKind> = { ok: "許可", cond: "条件付き許可", ng: "不可" };

export const SORT_KEYS = ["verdict", "name", "new"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export const SORT_LABEL: Record<SortKey, string> = { verdict: "判定順", name: "名前順", new: "新しい順" };

/** 検索語の最大文字数（検索欄の maxLength と同じ） */
export const QUERY_MAX = 60;

export type ListState = { q: string; verdicts: VerdictKey[]; purposes: Purpose[]; sort: SortKey };
export const DEFAULT_LIST_STATE: ListState = { q: "", verdicts: [], purposes: [], sort: "verdict" };

/** 判定の並び: 使用OK → 条件付きOK → 使用NG → 判定不能 */
const VERDICT_RANK: Record<VerdictKind, number> = { 許可: 0, 条件付き許可: 1, 不可: 2, 判定不能: 3 };

/** 絞り込み（判定・用途）が1つでも選ばれているか */
export const hasFilter = (s: ListState): boolean => s.verdicts.length > 0 || s.purposes.length > 0;
/** 検索語も絞り込みも無いか */
export const isPlainList = (s: ListState): boolean => !s.q.trim() && !hasFilter(s);

const keyOf = (kind: VerdictKind): VerdictKey | null => VERDICT_KEYS.find((k) => VERDICT_KEY_KIND[k] === kind) ?? null;

// ── URL のクエリ ⇔ 状態 ──

const pickList = <T extends string>(raw: string | null, valid: readonly T[]): T[] => {
  const set = new Set((raw ?? "").split(","));
  return valid.filter((v) => set.has(v)); // 不正な値は無視。順序は定義順にそろえる
};

/** URL のクエリ文字列（"?q=…" または "q=…"）から状態を作る。不正な値は既定に戻す */
export function parseListState(search: string): ListState {
  const params = new URLSearchParams(search);
  const sort = params.get("sort");
  return {
    q: (params.get("q") ?? "").slice(0, QUERY_MAX),
    verdicts: pickList(params.get("v"), VERDICT_KEYS),
    purposes: pickList(params.get("p"), PURPOSES),
    sort: (SORT_KEYS as readonly string[]).includes(sort ?? "") ? (sort as SortKey) : DEFAULT_LIST_STATE.sort,
  };
}

/** 状態を URL のクエリ文字列にする（既定のものは省略。何も無ければ空文字、あれば先頭に "?"） */
export function listStateToSearch(s: ListState): string {
  const params = new URLSearchParams();
  if (s.q.trim()) params.set("q", s.q);
  if (s.verdicts.length > 0) params.set("v", s.verdicts.join(","));
  if (s.purposes.length > 0) params.set("p", s.purposes.join(","));
  if (s.sort !== DEFAULT_LIST_STATE.sort) params.set("sort", s.sort);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

// ── 絞り込み・並べ替え ──

const matchesVerdict = (e: IndexEntry, s: ListState): boolean => {
  if (s.verdicts.length === 0) return true;
  const k = keyOf(e.verdict);
  return k !== null && s.verdicts.includes(k);
};
const matchesPurpose = (e: IndexEntry, s: ListState): boolean =>
  s.purposes.length === 0 || purposesOf(e).some((p) => s.purposes.includes(p));

const byName = (a: IndexEntry, b: IndexEntry): number => a.name.localeCompare(b.name, "ja");
const byVerdict = (a: IndexEntry, b: IndexEntry): number => VERDICT_RANK[a.verdict] - VERDICT_RANK[b.verdict] || byName(a, b);
const time = (e: IndexEntry): number => Date.parse(e.generatedAt) || 0;

/**
 * 表示する一覧。検索 → 判定・用途の絞り込み → 並べ替え。
 * 並べ替え「判定順」（既定）は、検索語があるとき一致の強いものを先に（同じ強さの中で判定順・五十音）。
 * 「名前順」「新しい順」は選ばれたとおりに並べる
 */
export function listEntries(index: readonly IndexEntry[], s: ListState): IndexEntry[] {
  const hits = searchEntries(index, s.q).filter((h) => matchesVerdict(h.entry, s) && matchesPurpose(h.entry, s));
  const searching = s.q.trim() !== "";
  const cmp = (a: { entry: IndexEntry; tier: number }, b: { entry: IndexEntry; tier: number }): number => {
    switch (s.sort) {
      case "name":
        return byName(a.entry, b.entry);
      case "new":
        return time(b.entry) - time(a.entry) || byName(a.entry, b.entry);
      default:
        return (searching ? a.tier - b.tier : 0) || byVerdict(a.entry, b.entry);
    }
  };
  return hits.sort(cmp).map((h) => h.entry);
}

export type FacetCounts = { verdict: Record<VerdictKey, number>; purpose: Record<Purpose, number> };

/**
 * 各チップに出す件数。自分以外の条件（検索語と、もう一方の絞り込み）を満たすもののうち、そのチップを選んだら出る件数
 */
export function facetCounts(index: readonly IndexEntry[], s: ListState): FacetCounts {
  const verdict: Record<VerdictKey, number> = { ok: 0, cond: 0, ng: 0 };
  const purpose: Record<Purpose, number> = { insect: 0, disease: 0, weed: 0, soil: 0, other: 0 };
  for (const { entry } of searchEntries(index, s.q)) {
    if (matchesPurpose(entry, s)) {
      const k = keyOf(entry.verdict);
      if (k) verdict[k]++;
    }
    if (matchesVerdict(entry, s)) for (const p of purposesOf(entry)) purpose[p]++;
  }
  return { verdict, purpose };
}
