// 判定記録のスプレッドシート同期（gas/sheet-sync.gs）の契約と、純粋なロジックの確認。
// Apps Script の機能を使わない関数だけを vm で読み込んで実行する。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { VERDICT_LABEL, materialBadgeOf } from "../src/domain/display";
import { SITE_NAME } from "../src/domain/site";
import { MATERIAL_CATEGORIES, VERDICT_KINDS, type MaterialCategory } from "../src/domain/verdict";

const read = (p: string) => readFileSync(path.join(process.cwd(), p), "utf8");

type SyncApi = {
  SYNC_VERDICT_LABEL: Record<string, string>;
  SYNC_CURRENT_HEADERS: string[];
  SYNC_HISTORY_HEADERS: string[];
  categoryLabel_: (c?: string) => string;
  planSync_: (index: Record<string, unknown>[], existing: string[][], nowIso: string) => { current: string[][]; history: string[][] };
  parseIndex_: (raw: unknown) => Record<string, unknown>[];
};
const loadSync = (): SyncApi => {
  const raw = vm.runInNewContext(
    `${read("gas/sheet-sync.gs")}\n;({ SYNC_VERDICT_LABEL, SYNC_CURRENT_HEADERS, SYNC_HISTORY_HEADERS, categoryLabel_, planSync_, parseIndex_ })`,
    {},
  ) as SyncApi;
  // vm の中で作られた配列・オブジェクトは別の実体なので、JSON を経由してテスト側の型に揃える
  const plain = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
  return {
    SYNC_VERDICT_LABEL: plain(raw.SYNC_VERDICT_LABEL),
    SYNC_CURRENT_HEADERS: plain(raw.SYNC_CURRENT_HEADERS),
    SYNC_HISTORY_HEADERS: plain(raw.SYNC_HISTORY_HEADERS),
    categoryLabel_: raw.categoryLabel_,
    planSync_: (i, e, n) => plain(raw.planSync_(plain(i), plain(e), n)),
    parseIndex_: (r) => plain(raw.parseIndex_(plain(r))),
  };
};

test("判定の表示名は VERDICT_LABEL と一致し、内部名は出さない", () => {
  const sync = loadSync();
  assert.deepEqual({ ...sync.SYNC_VERDICT_LABEL }, VERDICT_LABEL);
  assert.deepEqual(Object.keys(sync.SYNC_VERDICT_LABEL), [...VERDICT_KINDS]);
});

test("列の見出し", () => {
  const sync = loadSync();
  assert.deepEqual([...sync.SYNC_CURRENT_HEADERS], ["ID", "商品名", "区分", "種類", "登録番号", "判定", "状態", "判定日", "基準の版", "結果ページURL", "最終同期日時"]);
  assert.deepEqual([...sync.SYNC_HISTORY_HEADERS], ["記録日時", "ID", "商品名", "区分", "判定", "基準の版", "判定日", "変化"]);
});

test("区分の文言は materialBadgeOf と一致する", () => {
  const sync = loadSync();
  for (const c of MATERIAL_CATEGORIES as readonly MaterialCategory[]) {
    const b = materialBadgeOf(c, "");
    assert.equal(sync.categoryLabel_(c), b.sub ? `${b.label}・${b.sub}` : b.label, c);
  }
  assert.equal(sync.categoryLabel_(undefined), "農薬");
});

test("スプレッドシートの名前にサイト名を使い、ID・秘密情報をファイルに書かない", () => {
  const t = read("gas/sheet-sync.gs");
  assert.ok(t.includes(`"${SITE_NAME} 判定記録"`));
  assert.ok(!/SHEET_ID\s*=\s*["'][A-Za-z0-9_-]{20,}/.test(t));
  assert.ok(!/ghp_|github_pat_/.test(t));
  assert.ok(t.includes('getProperty("SHEET_ID")'));
});

const entry = (o: Record<string, unknown> = {}) => ({
  id: "24181", query: "ロハピ", name: "ロハピ", registrationNumber: "24181", pesticideType: "乳剤", verdict: "条件付き許可",
  generatedAt: "2026-11-28T13:38:05.226Z", criteriaVersion: 6, ...o,
});
const T1 = "2026-11-29T00:00:00.000Z";
const T2 = "2026-11-30T00:00:00.000Z";

test("行の作り方（JST・住民向けの文言・区分）", () => {
  const sync = loadSync();
  const p = sync.planSync_(
    [
      entry(),
      entry({ id: "q-0000000101", name: "みどりの活力液", registrationNumber: "", verdict: "許可", materialCategory: "農薬以外の資材", materialType: "活力剤", criteriaVersion: 7 }),
      entry({ id: "99", name: "=SUM(1)", criteriaVersion: undefined }),
    ],
    [],
    T1,
  );
  assert.equal(p.current.length, 3);
  assert.deepEqual(p.current[0].slice(0, 10), ["24181", "ロハピ", "農薬", "", "24181", "条件付きOK", "掲載中", "2026-11-28", "6", "https://keganokami.github.io/soil-safe-pesticide/?id=24181"]);
  assert.equal(p.current[0][10], "2026-11-29 09:00:00");
  assert.deepEqual(p.current[1].slice(0, 9), ["q-0000000101", "みどりの活力液", "農薬以外（活力剤・肥料など）", "活力剤", "", "使用OK", "掲載中", "2026-11-28", "7"]);
  assert.equal(p.current[2][1], "'=SUM(1)"); // 数式として解釈させない
  assert.equal(p.current[2][8], "1"); // 古いデータは第1版
  assert.deepEqual(p.history.map((h) => h[7]), ["新規", "新規", "新規"]);
  for (const row of [...p.current, ...p.history]) {
    for (const c of row) assert.ok(!/(?<!使用)許可|不可(?![欠能])/.test(String(c).replace("条件付き許可", "")), String(c));
  }
});

test("同期は冪等。変化があったときだけ履歴に追記し、掲載が終わった行は残す", () => {
  const sync = loadSync();
  const index = [entry(), entry({ id: "22506", name: "B", registrationNumber: "22506" })];
  const first = sync.planSync_(index, [], T1);
  // もう一度同じ内容で同期しても履歴は増えず、現在の判定は同じ（最終同期日時だけ変わる）
  const again = sync.planSync_(index, first.current, T2);
  assert.equal(again.history.length, 0);
  assert.deepEqual(again.current.map((r) => r.slice(0, 10)), first.current.map((r) => r.slice(0, 10)));
  // 判定が変わった
  const changed = sync.planSync_([entry({ verdict: "不可" }), index[1]], first.current, T2);
  assert.deepEqual(changed.history.map((h) => [h[1], h[4], h[7]]), [["24181", "使用NG", "判定変更"]]);
  // 判定は同じで、基準の版・判定日が変わった
  const rejudged = sync.planSync_([entry({ criteriaVersion: 7, generatedAt: "2026-11-30T01:00:00.000Z" }), index[1]], first.current, T2);
  assert.deepEqual(rejudged.history.map((h) => [h[1], h[5], h[6], h[7]]), [["24181", "7", "2026-11-30", "再判定"]]);
  // 掲載が終わった: 行は消さずに「掲載終了」、履歴は1回だけ
  const ended = sync.planSync_([index[1]], first.current, T2);
  assert.equal(ended.current.length, 2);
  assert.equal(ended.current[0][6], "掲載終了"); // 状態の列
  assert.equal(ended.current[0][5], "条件付きOK"); // 最後の判定は残す
  assert.deepEqual(ended.history.map((h) => [h[1], h[4], h[7]]), [["24181", "条件付きOK", "掲載終了"]]);
  const endedAgain = sync.planSync_([index[1]], ended.current, "2026-12-01T00:00:00.000Z");
  assert.equal(endedAgain.history.length, 0);
  assert.deepEqual(endedAgain.current[0], ended.current[0]);
  // 再び載ったら「新規」
  const back = sync.planSync_(index, ended.current, "2026-12-02T00:00:00.000Z");
  assert.deepEqual(back.history.map((h) => [h[1], h[7]]), [["24181", "新規"]]);
  assert.equal(back.current[0][5], "条件付きOK");
  assert.equal(back.current[0][6], "掲載中");
});

test("index の検査（形式が違えば止める。判定が不明な行は記録しない）", () => {
  const sync = loadSync();
  assert.throws(() => sync.parseIndex_({}));
  assert.equal(sync.parseIndex_([entry(), { id: "x", verdict: "なにか" }, null, { verdict: "許可" }]).length, 1);
});

test("setupSheetSync は開けない SHEET_ID を自動で作り直さない。作り直しは recreateSheetSync だけ。トリガーは重複して作らない", () => {
  const t = read("gas/sheet-sync.gs");
  const body = (name: string) => t.slice(t.indexOf(`function ${name}(`), t.indexOf("\n}\n", t.indexOf(`function ${name}(`)));
  const setup = body("setupSheetSync");
  assert.ok(setup.includes("recreateSheetSync を実行してください") && setup.includes("throw new Error"));
  const catchBlock = setup.slice(setup.indexOf("catch"), setup.indexOf("} else {"));
  assert.ok(catchBlock.length > 0 && !catchBlock.includes("createSheet_"));
  assert.ok(body("recreateSheetSync").includes("createSheet_()"));
  assert.ok(body("createSheet_").includes('setProperty("SHEET_ID"'));
  assert.ok(body("finishSetup_").includes("if (!has)"));
});

test("index に seasons（第9版）があっても、シートの行は変わらず、履歴も増えない", () => {
  const sync = loadSync();
  const plain = sync.planSync_([entry()], [], T1);
  const withSeasons = sync.planSync_([entry({ seasons: [{ season: "春", note: "a" }, { season: "秋", note: "b" }] })], [], T1);
  assert.deepEqual(withSeasons.current, plain.current);
  assert.equal(sync.parseIndex_([entry({ seasons: [{ season: "春", note: "a" }] })]).length, 1);
  assert.equal(sync.planSync_([entry({ seasons: [{ season: "夏", note: "a" }] })], plain.current, T2).history.length, 0);
});

test("index に keywords・purposes（検索用）があっても、シートの行は変わらず、履歴も増えない", () => {
  const sync = loadSync();
  const extra = { keywords: ["トマト", "アブラムシ類"], purposes: ["insect"] };
  const plain = sync.planSync_([entry()], [], T1);
  const withExtra = sync.planSync_([entry(extra)], [], T1);
  assert.deepEqual(withExtra.current, plain.current);
  assert.equal(sync.parseIndex_([entry(extra)]).length, 1);
  assert.equal(sync.planSync_([entry(extra)], plain.current, T2).history.length, 0);
});
