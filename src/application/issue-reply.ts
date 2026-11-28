// 生成結果から Issue への返信本文を作る。
import { VERDICT_LABEL } from "../domain/display";
import { VERDICT_KINDS } from "../domain/verdict";
import type { RunResult } from "./generate-verdicts";

export type ReplyOutcome = "published" | "ambiguous" | "rejected" | "failed";
export type ReplyInput = { query: string; rejectReason: string; results: RunResult[]; siteUrl: string };

const STATUSES: readonly string[] = ["generated", "skipped", "ambiguous", "rejected", "failed"];

/** RESULT_FILE の中身（信頼できない入力）から RunResult の配列を取り出す */
export function parseRunResults(raw: unknown): RunResult[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (x): x is RunResult =>
      typeof x === "object" && x !== null && typeof (x as RunResult).query === "string" && STATUSES.includes((x as RunResult).status),
  );
}

export function buildIssueReply(i: ReplyInput): { outcome: ReplyOutcome; body: string } {
  const { query, rejectReason, siteUrl } = i;
  if (!query) {
    return {
      outcome: "rejected",
      body: `このリクエストは受け付けられませんでした（${rejectReason || "入力内容を確認できませんでした"}）。\n\nこのサービスは、日本で販売されている**農薬の商品名**の判定専用です。商品名を確認のうえ、新しくIssueを立ててください。`,
    };
  }
  const r = i.results.find((x) => x.query === query);
  if (r && (r.status === "generated" || r.status === "skipped")) {
    const url = `${siteUrl}?id=${encodeURIComponent(r.id ?? "")}`;
    const label = r.verdict && (VERDICT_KINDS as readonly string[]).includes(r.verdict) ? VERDICT_LABEL[r.verdict] : (r.verdict ?? "");
    return {
      outcome: "published",
      body: `「${query}」の判定が${r.status === "skipped" ? "すでにあります" : "完了しました"}。\n\n**判定: ${label}**\n\n結果ページ（注意点・使い方・出典）: ${url}\n\n※ サイトへの反映には数分かかることがあります。`,
    };
  }
  if (r && r.status === "ambiguous") {
    const list = (r.candidates ?? [])
      .slice(0, 10)
      .map((c) => {
        const [n, no] = String(c).split(",");
        return `- ${n}（登録番号 ${no}）`;
      })
      .join("\n");
    return {
      outcome: "ambiguous",
      body: `「${query}」に当てはまる製品が複数見つかりました。下の候補から**登録番号**を選び、このIssueを編集して「登録番号」欄に数字を入れてください。編集すると自動で再判定します。\n\n${list}`,
    };
  }
  if (r && r.status === "rejected") {
    return {
      outcome: "rejected",
      body: `「${query}」は判定の対象外と判断しました（${r.message ?? "農薬の商品名として確認できませんでした"}）。サイトには掲載しません。\n\nこのサービスは、日本で販売されている**農薬・園芸資材の商品名**の判定専用です。正しい商品名がわかる場合は、ラベルの登録番号を添えて新しくIssueを立ててください。`,
    };
  }
  return { outcome: "failed", body: `「${query}」の判定中にエラーが発生しました。管理者が確認します。` };
}
