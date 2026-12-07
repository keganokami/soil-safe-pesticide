import { test } from "node:test";
import assert from "node:assert/strict";
import { decideVerdict } from "../../src/domain/criteria/policy";
import { isIndexEntry, isVerdictFile, toIndexEntry } from "../../src/domain/published";
import { SEASON_MONTHS, finalizeSeasons, normalizeSeasons, seasonOf } from "../../src/domain/season";
import { SEASONS, type Verdict } from "../../src/domain/verdict";
import { publishIndex } from "../../src/application/publish-index";
import { sanitizeVerdict } from "../../src/application/sanitize-verdict";
import { VERDICT_JSON_SCHEMA } from "../../src/application/research/verdict-schema";
import { SYSTEM_PROMPT } from "../../src/application/research/verdict-prompt";
import { CRITERIA_VERSION } from "../../src/domain/criteria/version";
import { fakeStore } from "../fakes";
import { clone, loadFixture, setKind } from "../helpers";

test("seasonOf: 12か月が重ならず全部決まる", () => {
  const expected = ["冬", "冬", "春", "春", "梅雨前", "梅雨前", "夏", "夏", "秋", "秋", "秋", "冬"];
  for (let m = 1; m <= 12; m++) assert.equal(seasonOf(m), expected[m - 1], `${m}月`);
  const all = SEASONS.flatMap((s) => [...SEASON_MONTHS[s]]);
  assert.equal(new Set(all).size, 12);
  assert.equal(all.length, 12);
  assert.throws(() => seasonOf(0));
  assert.throws(() => seasonOf(13));
  assert.throws(() => seasonOf(1.5));
});

test("normalizeSeasons: 重複を1つにまとめ、SEASONS の順に並べ、一言を1行60字にする", () => {
  const long = "あ".repeat(100);
  const r = normalizeSeasons([
    { season: "秋", note: "再発しやすい時期" },
    { season: "梅雨前", note: "予防に\n雨の予報が無い日に" },
    { season: "秋", note: "重複" },
    { season: "春", note: long },
  ]);
  assert.deepEqual(r.map((x) => x.season), ["春", "梅雨前", "秋"]);
  assert.equal(r[0].note.length, 60);
  assert.equal(r[1].note, "予防に 雨の予報が無い日に");
  assert.equal(r[2].note, "再発しやすい時期");
});

const withSeasons = (v: Verdict): Verdict => ({ ...v, seasons: [{ season: "夏", note: "生育期に" }, { season: "春", note: "植え付け前に" }] });

test("finalizeSeasons: 使用NG・判定不能では空、使用OKでは正規化、古いデータは変えない", () => {
  const v = withSeasons(loadFixture("22801").verdict);
  assert.deepEqual(finalizeSeasons(setKind(v, "不可")).seasons, []);
  assert.deepEqual(finalizeSeasons(setKind(v, "判定不能")).seasons, []);
  assert.deepEqual(finalizeSeasons(setKind(v, "許可")).seasons?.map((s) => s.season), ["春", "夏"]);
  const old = loadFixture("22801").verdict;
  assert.equal(finalizeSeasons(old), old);
  assert.ok(!("seasons" in finalizeSeasons(old)));
});

test("decideVerdict: コードが使用NGにしたときも seasons は空", () => {
  const f = loadFixture("21501"); // データ上のNG（AI が許可としても不可に直る）
  const d = decideVerdict(f.detail, setKind(withSeasons(f.verdict), "許可"));
  assert.equal(d.verdict.verdict, "不可");
  assert.deepEqual(d.verdict.seasons, []);
});

test("sanitizeVerdict: 不正な季節は捨て、一言を整える。使用NGでは空。古いデータは形を変えない", () => {
  const f = loadFixture("22801");
  const raw = { ...clone(f.verdict), verdict: "許可", seasons: [{ season: "秋", note: " 一言 " }, { season: "梅雨", note: "x" }, { season: "春", note: "y" }, "x"] };
  const r = sanitizeVerdict(raw, "generated");
  assert.ok(r.ok);
  assert.deepEqual(r.verdict.seasons, [{ season: "春", note: "y" }, { season: "秋", note: "一言" }]);
  const ng = sanitizeVerdict({ ...raw, verdict: "不可" }, "generated");
  assert.ok(ng.ok);
  assert.deepEqual(ng.verdict.seasons, []);
  // seasons が無い: 生成直後は空配列、公開前の再検査は付けない
  const { seasons: _s, ...noSeasons } = raw;
  void _s;
  const gen = sanitizeVerdict(noSeasons, "generated");
  const pub = sanitizeVerdict(noSeasons, "published");
  assert.ok(gen.ok && pub.ok);
  assert.deepEqual(gen.verdict.seasons, []);
  assert.ok(!("seasons" in pub.verdict));
});

test("index.json: seasons（季節と一言）が入り、古いデータでは省略される", async () => {
  const f = clone(loadFixture("22801"));
  f.verdict = withSeasons(f.verdict);
  const e = toIndexEntry(f.id, f, f.verdict);
  assert.deepEqual(e.seasons, [{ season: "春", note: "植え付け前に" }, { season: "夏", note: "生育期に" }]);
  assert.ok(isIndexEntry(e));
  const old = loadFixture("24181");
  const oe = toIndexEntry(old.id, old, old.verdict);
  assert.ok(!("seasons" in oe));
  assert.ok(isIndexEntry(oe));
  assert.equal(isIndexEntry({ ...e, seasons: [{ season: "雨季", note: "x" }] }), false);
  assert.equal(isIndexEntry({ ...e, seasons: "春" }), false);
  const { store } = fakeStore({ "22801": f, "24181": old });
  const { index } = await publishIndex(store, { rewrite: false });
  assert.deepEqual(index.find((x) => x.id === "22801")?.seasons?.map((s) => s.season), ["春", "夏"]);
  assert.ok(!("seasons" in (index.find((x) => x.id === "24181") ?? {})));
});

test("isVerdictFile: seasons の型を検査し、無くても通る", () => {
  const f = clone(loadFixture("22801"));
  assert.ok(isVerdictFile(f));
  f.verdict = withSeasons(f.verdict);
  assert.ok(isVerdictFile(f));
  const bad = clone(f) as unknown as { verdict: { seasons: unknown } };
  bad.verdict.seasons = [{ season: "雨季", note: "x" }];
  assert.equal(isVerdictFile(bad), false);
});

test("第9版: スキーマ・プロンプト・版", () => {
  const s = VERDICT_JSON_SCHEMA as unknown as { required: string[]; properties: { seasons: { items: { properties: { season: { enum: string[] } } } } } };
  assert.ok(s.required.includes("seasons"));
  assert.deepEqual(s.properties.seasons.items.properties.season.enum, [...SEASONS]);
  assert.ok(SYSTEM_PROMPT.includes("seasons"));
  assert.equal(CRITERIA_VERSION, 10);
});
