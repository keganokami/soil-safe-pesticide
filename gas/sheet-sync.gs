/**
 * 判定記録のスプレッドシート同期（Google Apps Script）
 *
 * このアプリの判定を「承認の記録」として扱い、アプリ以外（Google スプレッドシート）にも残す。
 * 公開サイトの判定データ（data/index.json）を読みに行くだけで、GitHub 側に新しい秘密情報は増やさない。
 *
 * セットアップ（docs/OPERATIONS.md「判定記録のスプレッドシート」参照）
 *   1. form-to-issue.gs と同じ Apps Script プロジェクトに、このファイルも clasp push する
 *   2. 関数 setupSheetSync を1回実行（初回は権限の承認が出る）→ スプレッドシートが作られ、毎日1回の同期が登録される
 *   3. ログに出るスプレッドシートの共有は手動で設定する
 *
 * スプレッドシートの ID はスクリプトプロパティ SHEET_ID に保存する（リポジトリには書かない）。
 * シート名・列に場所の情報は入れない。
 *
 * 同期は冪等: 何回実行しても同じ結果になり、「履歴」は判定・基準の版・判定日が変わったときだけ増える。
 */

const SYNC_SITE_URL = "https://keganokami.github.io/soil-safe-pesticide/";
const SYNC_INDEX_URL = SYNC_SITE_URL + "data/index.json";
const SYNC_SHEET_TITLE = "菜園で使える？資材チェック 判定記録";
const SYNC_SHEET_CURRENT = "現在の判定";
const SYNC_SHEET_HISTORY = "履歴";
const SYNC_ENDED = "掲載終了";
const SYNC_ACTIVE = "掲載中";

// 住民向けの判定の呼び方（src/domain/display.ts の VERDICT_LABEL と一致させる。test/contracts.test.ts が確認する）
const SYNC_VERDICT_LABEL = { "許可": "使用OK", "条件付き許可": "条件付きOK", "不可": "使用NG", "判定不能": "判定不能" };

const SYNC_CURRENT_HEADERS = ["ID", "商品名", "区分", "種類", "登録番号", "判定", "状態", "判定日", "基準の版", "結果ページURL", "最終同期日時"];
const SYNC_HISTORY_HEADERS = ["記録日時", "ID", "商品名", "区分", "判定", "基準の版", "判定日", "変化"];
const SYNC_CHANGE = { added: "新規", verdict: "判定変更", rejudged: "再判定", ended: "掲載終了" };

// 「現在の判定」の列の位置
const SYNC_COL = { id: 0, name: 1, category: 2, type: 3, reg: 4, verdict: 5, state: 6, date: 7, version: 8, url: 9, synced: 10 };

// ── 純粋なロジック（Apps Script の機能を使わない。Node のテストからも実行して確認する） ──

/** 住民向けの区分の文言（src/domain/display.ts の materialBadgeOf と一致させる） */
function categoryLabel_(category) {
  switch (category) {
    case "特定防除資材":
      return "農薬・特定防除資材";
    case "防除をうたう未登録品":
      return "農薬登録なし";
    case "指定保留資材":
      return "農薬以外・木酢液など";
    case "農薬以外の資材":
      return "農薬以外（活力剤・肥料など）";
    default:
      return "農薬"; // 区分が無い古いデータは農薬
  }
}

/** ISO8601 を日本時間（JST）の "yyyy-MM-dd HH:mm:ss" にする。読めなければ空文字 */
function jstDateTime_(iso) {
  const t = Date.parse(iso);
  if (isNaN(t)) return "";
  return new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 19).replace("T", " ");
}
function jstDate_(iso) {
  return jstDateTime_(iso).slice(0, 10);
}

/** 数式として解釈されないように、= + - @ で始まる文字は先頭に ' を付ける */
function safeCell_(v) {
  const s = String(v === undefined || v === null ? "" : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** index.json の1行 → 「現在の判定」の1行 */
function toCurrentRow_(e, nowIso) {
  return [
    safeCell_(e.id),
    safeCell_(e.name),
    categoryLabel_(e.materialCategory),
    safeCell_(e.materialType || ""),
    safeCell_(e.registrationNumber || ""),
    SYNC_VERDICT_LABEL[e.verdict] || String(e.verdict),
    SYNC_ACTIVE,
    jstDate_(e.generatedAt),
    String(e.criteriaVersion || 1),
    SYNC_SITE_URL + "?id=" + encodeURIComponent(e.id),
    jstDateTime_(nowIso),
  ];
}

/** 「履歴」の1行 */
function toHistoryRow_(currentRow, change, nowIso) {
  return [jstDateTime_(nowIso), currentRow[SYNC_COL.id], currentRow[SYNC_COL.name], currentRow[SYNC_COL.category], currentRow[SYNC_COL.verdict], currentRow[SYNC_COL.version], currentRow[SYNC_COL.date], change];
}

/**
 * index と、いまのシートの内容（ヘッダーを除く2次元配列。文字列）から、新しい「現在の判定」と追記する「履歴」を作る。
 * 履歴に足すのは、新しい行・(判定, 基準の版, 判定日) が変わった行・掲載が終わった行だけ。
 */
function planSync_(index, existing, nowIso) {
  const byId = Object.create(null);
  index.forEach((e) => {
    if (!(e.id in byId)) byId[e.id] = e;
  });
  const current = [];
  const history = [];
  const seen = Object.create(null);
  existing.forEach((old) => {
    const id = String(old[SYNC_COL.id]).replace(/^'/, "");
    seen[id] = true;
    const e = byId[id];
    if (!e) {
      if (old[SYNC_COL.state] === SYNC_ENDED) {
        current.push(old); // すでに掲載終了。変えない
      } else {
        const ended = old.slice();
        ended[SYNC_COL.state] = SYNC_ENDED; // 判定の列は最後の判定のまま残す
        ended[SYNC_COL.synced] = jstDateTime_(nowIso);
        current.push(ended);
        history.push(toHistoryRow_(ended, SYNC_CHANGE.ended, nowIso));
      }
      return;
    }
    const row = toCurrentRow_(e, nowIso);
    current.push(row);
    let change = "";
    if (old[SYNC_COL.state] === SYNC_ENDED) change = SYNC_CHANGE.added; // 掲載が再開された
    else if (old[SYNC_COL.verdict] !== row[SYNC_COL.verdict]) change = SYNC_CHANGE.verdict;
    else if (old[SYNC_COL.version] !== row[SYNC_COL.version] || old[SYNC_COL.date] !== row[SYNC_COL.date]) change = SYNC_CHANGE.rejudged;
    if (change) history.push(toHistoryRow_(row, change, nowIso));
  });
  index.forEach((e) => {
    if (seen[e.id]) return;
    seen[e.id] = true;
    const row = toCurrentRow_(e, nowIso);
    current.push(row);
    history.push(toHistoryRow_(row, SYNC_CHANGE.added, nowIso));
  });
  return { current: current, history: history };
}

/** 取得した index.json（信頼できない入力）から、記録できる行だけを取り出す */
function parseIndex_(raw) {
  if (!Array.isArray(raw)) throw new Error("index.json の形式が不正です");
  return raw.filter((e) => e && typeof e.id === "string" && e.id && typeof e.verdict === "string" && e.verdict in SYNC_VERDICT_LABEL);
}

// ── Apps Script の機能を使う部分 ──

function fetchIndex_() {
  const res = UrlFetchApp.fetch(SYNC_INDEX_URL + "?t=" + Date.now(), { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error("index.json を取得できませんでした: " + res.getResponseCode());
  return parseIndex_(JSON.parse(res.getContentText()));
}

function ensureSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight("bold");
  sheet.setFrozenRows(1);
  return sheet;
}

/** 記録用のスプレッドシートを新しく作り、SHEET_ID に保存する */
function createSheet_() {
  const ss = SpreadsheetApp.create(SYNC_SHEET_TITLE);
  PropertiesService.getScriptProperties().setProperty("SHEET_ID", ss.getId());
  ss.getSheets()[0].setName(SYNC_SHEET_CURRENT);
  return ss;
}

/** シートの見出しを整え、毎日1回の同期トリガーを（無いときだけ）登録して、最初の同期を行う */
function finishSetup_(ss) {
  ensureSheet_(ss, SYNC_SHEET_CURRENT, SYNC_CURRENT_HEADERS);
  ensureSheet_(ss, SYNC_SHEET_HISTORY, SYNC_HISTORY_HEADERS);
  // 既存の同期トリガーがあれば重複して作らない
  const has = ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === "syncVerdicts");
  if (!has) ScriptApp.newTrigger("syncVerdicts").timeBased().everyDays(1).atHour(6).create();
  Logger.log("スプレッドシート（共有は手動で設定してください）: " + ss.getUrl());
  syncVerdicts();
}

/** 初回だけ実行: 記録用のスプレッドシートを作り、毎日1回の同期を登録する。SHEET_ID のスプレッドシートが開けないときは自動では作り直さずエラーにする */
function setupSheetSync() {
  const id = PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  let ss;
  if (id) {
    try {
      ss = SpreadsheetApp.openById(id);
    } catch (err) {
      throw new Error("SHEET_ID のスプレッドシートを開けません。削除した場合は recreateSheetSync を実行してください（" + err + "）");
    }
  } else {
    ss = createSheet_();
  }
  finishSetup_(ss);
}

/** 明示的に実行したときだけ、スプレッドシートを新しく作り直して SHEET_ID を更新する（削除した場合や、列の並びを変えた場合） */
function recreateSheetSync() {
  finishSetup_(createSheet_());
}

/** 公開サイトの判定データを読み、スプレッドシートに記録する（毎日1回のトリガーでも実行される） */
function syncVerdicts() {
  const id = PropertiesService.getScriptProperties().getProperty("SHEET_ID");
  if (!id) throw new Error("SHEET_ID がありません。先に setupSheetSync を実行してください");
  const index = fetchIndex_();
  const ss = SpreadsheetApp.openById(id);
  const currentSheet = ensureSheet_(ss, SYNC_SHEET_CURRENT, SYNC_CURRENT_HEADERS);
  const historySheet = ensureSheet_(ss, SYNC_SHEET_HISTORY, SYNC_HISTORY_HEADERS);

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const n = currentSheet.getLastRow() - 1;
    const existing = n > 0 ? currentSheet.getRange(2, 1, n, SYNC_CURRENT_HEADERS.length).getDisplayValues() : [];
    // 取得の失敗などで index が空になったときに、全件を「掲載終了」にしてしまわない
    if (index.length === 0 && existing.length > 0) throw new Error("index.json が空のため、同期を中止しました");
    const plan = planSync_(index, existing, new Date().toISOString());

    if (plan.current.length > 0) {
      const range = currentSheet.getRange(2, 1, plan.current.length, SYNC_CURRENT_HEADERS.length);
      // 判定日・版は文字のまま保存する（日付や数値に自動変換されると、次回の比較がずれる）
      currentSheet.getRange(2, SYNC_COL.date + 1, plan.current.length, 2).setNumberFormat("@");
      range.setValues(plan.current);
    }
    if (plan.history.length > 0) {
      const start = historySheet.getLastRow() + 1;
      historySheet.getRange(start, 1, plan.history.length, SYNC_HISTORY_HEADERS.length).setNumberFormat("@").setValues(plan.history);
    }
    Logger.log("同期しました: 現在の判定 " + plan.current.length + " 件 / 履歴に " + plan.history.length + " 件を追記");
  } finally {
    lock.releaseLock();
  }
}
