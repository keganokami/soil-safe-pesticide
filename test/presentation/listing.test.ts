import { test } from "node:test";
import assert from "node:assert/strict";
import type { IndexEntry } from "../../src/domain/published";
import type { VerdictKind } from "../../src/domain/verdict";
import {
  DEFAULT_LIST_STATE, facetCounts, hasFilter, isPlainList, listEntries, listStateToSearch, parseListState, type ListState,
} from "../../src/presentation/listing";

const e = (id: string, name: string, verdict: VerdictKind, generatedAt: string, extra: Partial<IndexEntry> = {}): IndexEntry => ({
  id, query: name, name, registrationNumber: id, pesticideType: "殺虫剤", verdict, generatedAt, ...extra,
});
const index = [
  e("1", "ウ殺虫スプレー", "不可", "2026-03-01T00:00:00Z"),
  e("2", "ア殺菌液", "許可", "2026-01-01T00:00:00Z", { pesticideType: "殺菌剤" }),
  e("3", "イ液肥", "条件付き許可", "2026-05-01T00:00:00Z", { materialCategory: "農薬以外の資材", pesticideType: "液体肥料" }),
  e("4", "エ殺虫殺菌剤", "許可", "2026-02-01T00:00:00Z", { pesticideType: "殺虫殺菌剤", purposes: ["insect", "disease"] }),
  e("5", "オ活力液", "判定不能", "2026-04-01T00:00:00Z", { materialCategory: "農薬以外の資材", pesticideType: "植物活力剤" }),
  e("6", "ア除草剤", "条件付き許可", "2026-06-01T00:00:00Z", { pesticideType: "除草剤" }),
];
const st = (p: Partial<ListState> = {}): ListState => ({ ...DEFAULT_LIST_STATE, ...p });
const ids = (s: ListState) => listEntries(index, s).map((x) => x.id);

test("既定の並び: 使用OK → 条件付きOK → 使用NG → 判定不能、同じ判定の中は五十音", () => {
  assert.deepEqual(ids(st()), ["2", "4", "6", "3", "1", "5"]);
});

test("名前順・新しい順", () => {
  assert.deepEqual(ids(st({ sort: "name" })), ["2", "6", "3", "1", "4", "5"]);
  assert.deepEqual(ids(st({ sort: "new" })), ["6", "3", "5", "1", "4", "2"]);
});

test("検索語があるとき判定順は一致の強いものが先、名前順・新しい順は選んだとおり", () => {
  const list = [
    e("a", "他社の殺虫風スプレー", "許可", "2026-01-01T00:00:00Z"),
    e("b", "殺虫スプレー", "不可", "2026-01-02T00:00:00Z"),
  ];
  assert.deepEqual(listEntries(list, st({ q: "殺虫" })).map((x) => x.id), ["b", "a"]);
  assert.deepEqual(listEntries(list, st({ q: "殺虫", sort: "name" })).map((x) => x.id), ["b", "a"].sort((x, y) => list.find((v) => v.id === x)!.name.localeCompare(list.find((v) => v.id === y)!.name, "ja")));
  assert.deepEqual(listEntries(list, st({ q: "殺虫", sort: "new" })).map((x) => x.id), ["b", "a"]);
});

test("判定の絞り込み（複数選択は OR）", () => {
  assert.deepEqual(ids(st({ verdicts: ["ok"] })), ["2", "4"]);
  assert.deepEqual(ids(st({ verdicts: ["ok", "ng"] })), ["2", "4", "1"]);
  assert.ok(!ids(st({ verdicts: ["ok", "cond", "ng"] })).includes("5")); // 判定不能は絞り込み中は出ない
});

test("用途の絞り込み（複数選択は OR。虫と病気の両方を持つものは両方に出る）", () => {
  assert.deepEqual(ids(st({ purposes: ["insect"] })), ["4", "1"]);
  assert.deepEqual(ids(st({ purposes: ["disease"] })), ["2", "4"]);
  assert.deepEqual(ids(st({ purposes: ["soil"] })), ["3", "5"]);
  assert.deepEqual(ids(st({ purposes: ["weed"] })), ["6"]);
  assert.deepEqual(ids(st({ purposes: ["insect", "weed"] })).sort(), ["1", "4", "6"]);
});

test("判定 × 用途 × 検索語の組み合わせ（AND）", () => {
  assert.deepEqual(ids(st({ verdicts: ["ok"], purposes: ["disease"] })), ["2", "4"]);
  assert.deepEqual(ids(st({ verdicts: ["ng"], purposes: ["disease"] })), []);
  assert.deepEqual(ids(st({ verdicts: ["ok"], purposes: ["insect"], q: "殺菌" })), ["4"]);
});

test("件数: 自分以外の条件を満たすものを数える", () => {
  const all = facetCounts(index, st());
  assert.deepEqual(all.verdict, { ok: 2, cond: 2, ng: 1 });
  assert.deepEqual(all.purpose, { insect: 2, disease: 2, weed: 1, soil: 2, other: 0 });
  const f = facetCounts(index, st({ verdicts: ["ok"] }));
  assert.deepEqual(f.verdict, { ok: 2, cond: 2, ng: 1 }); // 判定の件数は判定の絞り込みを無視する
  assert.deepEqual(f.purpose, { insect: 1, disease: 2, weed: 0, soil: 0, other: 0 });
  const g = facetCounts(index, st({ purposes: ["insect"] }));
  assert.deepEqual(g.verdict, { ok: 1, cond: 0, ng: 1 });
});

test("古い項目（purposes・keywords 無し）でも動く", () => {
  assert.equal(listEntries(index, st({ purposes: ["weed"] })).length, 1);
});

test("URL のクエリ ⇔ 状態", () => {
  assert.equal(listStateToSearch(DEFAULT_LIST_STATE), "");
  const s = st({ q: "トマト アブラムシ", verdicts: ["ok", "cond"], purposes: ["insect"], sort: "name" });
  const qs = listStateToSearch(s);
  assert.ok(qs.startsWith("?"));
  assert.deepEqual(parseListState(qs), s);
  assert.equal(listStateToSearch(st({ verdicts: ["ok", "cond"] })), "?v=ok%2Ccond");
  assert.deepEqual(parseListState("?q=ロハピ&v=ok,cond&p=insect&sort=name"), st({ q: "ロハピ", verdicts: ["ok", "cond"], purposes: ["insect"], sort: "name" }));
});

test("URL のクエリ: 不正な値は無視し、順序は定義順にそろえる", () => {
  assert.deepEqual(parseListState("?v=zzz,ng,ok&p=bad,weed&sort=hoge"), st({ verdicts: ["ok", "ng"], purposes: ["weed"] }));
  assert.deepEqual(parseListState("?id=24181"), DEFAULT_LIST_STATE);
  assert.deepEqual(parseListState(""), DEFAULT_LIST_STATE);
  assert.equal(parseListState(`?q=${"あ".repeat(100)}`).q.length, 60);
  assert.equal(listStateToSearch(st({ q: "   " })), "");
});

test("hasFilter / isPlainList", () => {
  assert.ok(isPlainList(DEFAULT_LIST_STATE));
  assert.ok(!isPlainList(st({ q: "a" })));
  assert.ok(!isPlainList(st({ purposes: ["soil"] })));
  assert.ok(!hasFilter(st({ q: "a", sort: "name" })));
  assert.ok(hasFilter(st({ verdicts: ["ng"] })));
});
