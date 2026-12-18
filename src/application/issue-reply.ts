// 生成結果から Issue への返信本文を作る。
import { VERDICT_LABEL, materialBadgeOf } from "../domain/display";
import { VERDICT_KINDS, isMaterialCategory } from "../domain/verdict";
import type { RunResult } from "./generate-verdicts";

export type ReplyOutcome = "published" | "ambiguous" | "rejected" | "blocked" | "limited" | "failed";
export type ReplyInput = {
  query: string;
  issue: number;
  limitReason: string;
  rejectReason: string;
  rejectKind: string;
  results: RunResult[];
  siteUrl: string;
};

const STATUSES: readonly string[] = ["generated", "skipped", "ambiguous", "rejected", "failed"];

/** RESULT_FILE の中身（信頼できない入力）から RunResult の配列を取り出す */
export function parseRunResults(raw: unknown): RunResult[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (x): x is RunResult =>
      typeof x === "object" && x !== null && typeof (x as RunResult).query === "string" && STATUSES.includes((x as RunResult).status),
  );
}

/** 対象外・NGワード・個人情報など、入力内容を Issue に残したくない場合の返信（入力は引用しない） */
const BLOCKED_BODY =
  "このリクエストは受け付けられませんでした。\n\nこのサービスは、日本で販売されている**農薬・園芸資材（活力剤・肥料など）の商品名**の判定専用です。";

export function buildIssueReply(i: ReplyInput): { outcome: ReplyOutcome; body: string } {
  const { query, siteUrl } = i;
  // 不適切な入力は、回数制限より先に扱う（制限中でも題名・本文を消してロックするため）
  if (!query && (i.rejectKind === "ng_word" || i.rejectKind === "personal_info")) return { outcome: "blocked", body: BLOCKED_BODY };
  if (i.limitReason) {
    return {
      outcome: "limited",
      body: `回数制限のため、今回は判定を行いませんでした（${i.limitReason}）。\n\nこのIssueは開いたままにしておき、管理者が確認します。`,
    };
  }
  if (!query) {
    if (i.rejectReason) {
      return {
        outcome: "rejected",
        body: `このリクエストは受け付けられませんでした（${i.rejectReason}）。\n\nこのサービスは、日本で販売されている**農薬・園芸資材（活力剤・肥料など）の商品名**の判定専用です。商品名を確認のうえ、フォームからもう一度リクエストしてください。`,
      };
    }
    return { outcome: "failed", body: "受付処理でエラーが発生しました。管理者が確認します。" };
  }
  const r = i.results.find((x) => x.issue === i.issue);
  if (!r) return { outcome: "failed", body: `「${query}」の判定中にエラーが発生しました。管理者が確認します。` };
  if (r.status === "generated" || r.status === "skipped") {
    const url = `${siteUrl}?id=${encodeURIComponent(r.id ?? "")}`;
    const label = r.verdict && (VERDICT_KINDS as readonly string[]).includes(r.verdict) ? VERDICT_LABEL[r.verdict] : (r.verdict ?? "");
    const badge = isMaterialCategory(r.category) ? materialBadgeOf(r.category, "") : null;
    const kind = badge ? `\n\n区分: ${badge.label}${badge.sub ? `（${badge.sub}）` : ""}` : "";
    const pageLabel = r.pageVerdict && (VERDICT_KINDS as readonly string[]).includes(r.pageVerdict) ? VERDICT_LABEL[r.pageVerdict] : "";
    const pageNote = pageLabel && r.pageVerdict !== "不可" ? `\n\n結果ページの判定（${pageLabel}）は、土づくりに使う場合のものです。` : "";
    const why = r.reason ? `\n\n理由: ${r.reason}。${pageNote}` : "";
    const name = r.name && r.name !== query ? `「${r.name}」（リクエスト「${query}」）` : `「${query}」`;
    return {
      outcome: "published",
      body: `${name}の判定が${r.status === "skipped" ? "すでにあります" : "完了しました"}。\n\n**${r.reason ? "病害虫対策としての判定" : "判定"}: ${label}**${kind}${why}\n\n結果ページ（注意点・使い方・出典）: ${url}\n\n※ サイトへの反映には数分かかることがあります。`,
    };
  }
  if (r.status === "ambiguous") {
    const list = (r.candidates ?? [])
      .slice(0, 10)
      .map((c) => {
        const [n, no] = String(c).split(",");
        return `- ${n}（登録番号 ${no}）`;
      })
      .join("\n");
    return {
      outcome: "ambiguous",
      body: `「${query}」に当てはまる製品が複数見つかりました。下の候補から**登録番号**を選び、フォームの「登録番号」欄にその数字を入れて、もう一度リクエストしてください（GitHubから立てたIssueなら、このIssueの「登録番号」欄を編集しても自動で再判定します）。\n\n${list}`,
    };
  }
  if (r.status === "rejected") {
    if (r.rejectKind === "off_topic" || r.rejectKind === "ng_word" || r.rejectKind === "personal_info") return { outcome: "blocked", body: BLOCKED_BODY };
    return {
      outcome: "rejected",
      body: `「${query}」は判定の対象外と判断しました（${r.message ?? "農薬・園芸資材の商品名として確認できませんでした"}）。サイトには掲載しません。\n\nこのサービスは、日本で販売されている**農薬・園芸資材（活力剤・肥料など）の商品名**の判定専用です。正しい商品名がわかる場合は（農薬なら、ラベルの登録番号も添えて）、フォームからもう一度リクエストしてください。`,
    };
  }
  return { outcome: "failed", body: `「${query}」の判定中にエラーが発生しました。管理者が確認します。` };
}
