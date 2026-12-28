// 判定の生成（ユースケース）。ポート経由で FAMIC・AI・保存先を使う。
import { isPendingPestRequest } from "../domain/criteria/material";
import { decideVerdict } from "../domain/criteria/policy";
import { R_PENDING } from "../domain/criteria/text";
import { VERDICT_LABEL, categoryOf, isPesticideSide } from "../domain/display";
import { CRITERIA_VERSION } from "../domain/criteria/version";
import { isFreshVerdict, isVerdictFile, type VerdictFile } from "../domain/published";
import { checkProductName, type RejectKind } from "../domain/request";
import type { MaterialCategory, VerdictKind } from "../domain/verdict";
import { cleanText } from "../domain/text";
import { collectEntries } from "./collect-entries";
import type { RunConfig } from "./config";
import type { AgentRunner, Clock, Logger, RegistrationRepository, RequestSource, VerdictStore } from "./ports";
import { isDifferentVariant, resolveRegistration } from "./resolve-registration";
import { buildGateRequest, parseGateResult } from "./research/relevance-gate";
import { buildVerdictRequest } from "./research/verdict-prompt";
import { sanitizeVerdict } from "./sanitize-verdict";

export type RunResult = {
  query: string;
  issue?: number;
  status: "generated" | "skipped" | "ambiguous" | "rejected" | "failed";
  id?: string;
  /** 判定した製品の正式名（リクエストの語と違うことがある） */
  name?: string;
  verdict?: VerdictKind;
  /** 資材の区分（判定が出たときだけ） */
  category?: MaterialCategory;
  /** 判定済みの結果を返すとき、今回のリクエストの目的では使えない理由（ファイルは書き換えない） */
  reason?: string;
  /** reason があるとき、結果ページに載っている既存の判定 */
  pageVerdict?: VerdictKind;
  message?: string;
  candidates?: string[];
  rejectKind?: RejectKind;
};

export type GenerateDeps = {
  registrations: RegistrationRepository;
  agent: AgentRunner;
  store: VerdictStore;
  requests: RequestSource;
  clock: Clock;
  log: Logger;
  sha1Hex: (s: string) => string;
};

export type RunSummary = { results: RunResult[]; generated: number; failed: number };

/** 農薬の登録番号（数字のみ） */
const REG_NO_RE = /^[0-9]{1,6}$/;

/** 判定済み（skipped）の結果。木酢液などの指定保留資材は、今回のリクエストが病害虫対策なら使用NG扱いで返す */
function skippedResult(file: VerdictFile, crops: string | undefined): Omit<RunResult, "query" | "issue"> {
  const category = categoryOf(file.verdict);
  const pestUse = isPendingPestRequest(category, crops);
  return {
    status: "skipped",
    id: file.id,
    name: file.verdict.product.name,
    verdict: pestUse ? "不可" : file.verdict.verdict,
    ...(pestUse ? { pageVerdict: file.verdict.verdict } : {}),
    category,
    ...(pestUse ? { reason: R_PENDING } : {}),
    message: "判定済み",
  };
}

const errMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export async function generateVerdicts(deps: GenerateDeps, config: RunConfig): Promise<RunSummary> {
  const { registrations, agent, store, clock, log } = deps;
  const entries = await collectEntries(deps.requests, config);
  const results: RunResult[] = [];
  let generated = 0;
  let failed = 0;

  for (const e of entries) {
    if (generated >= config.maxPerRun) {
      log.report(`- 上限 ${config.maxPerRun} 件に達したため残りは次回`);
      break;
    }
    const issue = e.req?.issue;
    const push = (r: Omit<RunResult, "query" | "issue">) => results.push({ query: e.query, ...(issue !== undefined ? { issue } : {}), ...r });
    // 期限内でも作り直すのは、FORCE かつ ONLY に指定された商品だけ（Issue 起点の実行は強制しない）
    const forced = config.force && config.only.includes(e.query);

    // ① 入力ゲート
    const input = checkProductName(e.query);
    if (!input.ok) {
      log.report(`- 🚫 ${e.query}: 入力ゲートで除外（${input.reason}）`);
      push({ status: "rejected", message: input.reason, rejectKind: input.kind });
      continue;
    }

    let resolved;
    try {
      resolved = await resolveRegistration(e, registrations, deps.sha1Hex);
    } catch (err) {
      log.report(`- ⚠️ ${e.query}: 登録情報の取得に失敗 (${errMessage(err)})`);
      push({ status: "failed", message: `登録情報の取得に失敗: ${errMessage(err)}` });
      failed++;
      continue;
    }
    if (resolved.kind === "ambiguous") {
      log.report(`- ⚠️ ${e.query}: 候補が複数 → ${resolved.candidates.join(" / ")}`);
      push({ status: "ambiguous", candidates: resolved.candidates });
      continue;
    }
    let id = resolved.id;
    let detail = resolved.kind === "found" ? resolved.detail : null;

    try {
      // 強制のときは既存ファイルを読まない（壊れていても作り直せるように）。読めない・壊れている場合は期限切れ扱い
      const prev = forced ? null : await store.read(id).catch(() => null);
      // 期限内かつ現行の判定基準で作られたものは作り直さない（基準を改定したら自動で再判定）
      if (isVerdictFile(prev) && isFreshVerdict(prev, clock.now().getTime(), config.staleDays)) {
        push({ ...skippedResult(prev, e.req?.crops), id });
        continue;
      }

      // ② 対象判定ゲート（農薬登録が見つからなかったものだけ）
      if (!detail) {
        const g = parseGateResult(await agent.run(buildGateRequest(e.query, config.gateModel)));
        if (g.category === "対象外") {
          log.report(`- 🚫 ${e.query}: 対象判定ゲートで除外（${cleanText(g.reason, 200)}）`);
          push({ status: "rejected", message: "農薬・園芸資材の商品名として確認できませんでした", rejectKind: "off_topic" });
          continue;
        }
      }

      log.progress(`▶ ${e.query} (${id}) を判定中…`);
      const raw = await agent.run(buildVerdictRequest({ query: e.query, detail, req: e.req, model: config.model, effort: config.effort }));

      // ③ 出力ゲート
      let checked = sanitizeVerdict(raw, "generated");
      if (!checked.ok) {
        log.report(`- 🚫 ${e.query} (${id}): 出力ゲートで除外（${checked.reason}）`);
        push({ status: "rejected", message: "判定結果が公開基準を満たしませんでした", rejectKind: "output_gate" });
        continue;
      }
      // 表記ゆれ（「スプレイ」など）で FAMIC 検索に掛からなかったが、AI が登録番号を特定できた場合は、
      // その番号で登録情報を引き直す。見つかれば正式な番号で扱い（既存の判定があればそれを案内）、
      // 適用表つきで判定し直す（適用表が無いと「そのまま使えるスプレー」などの判定ができないため）
      const aiRegNo = checked.verdict.product.registrationNumber?.trim() ?? "";
      // （登録農薬と申告されたものだけ。肥料の登録番号などを農薬の登録番号と取り違えないため）
      // （登録農薬と確認された、または農薬と申告されたものだけ。肥料の登録番号などを農薬の登録番号と取り違えないため。
      // 見つかったときだけ登録情報つきの農薬として判定し直す。見つからなければ、農薬登録を確認できないものとして判定する）
      if (!detail && REG_NO_RE.test(aiRegNo) && (checked.verdict.product.isRegisteredPesticide || checked.verdict.product.materialCategory === "農薬")) {
        const found = await registrations.getDetail(aiRegNo).catch(() => null);
        // 「殺虫剤入り」など、依頼と別の製品の登録情報には付け替えない
        if (found && !isDifferentVariant(e.query, found.name)) {
          log.report(`- 🔁 ${e.query}: 登録番号 ${aiRegNo} の登録情報で判定し直します`);
          id = aiRegNo;
          detail = found;
          const prev2 = await store.read(id).catch(() => null);
          if (isVerdictFile(prev2) && isFreshVerdict(prev2, clock.now().getTime(), config.staleDays)) {
            push({ ...skippedResult(prev2, e.req?.crops), id });
            continue;
          }
          checked = sanitizeVerdict(await agent.run(buildVerdictRequest({ query: e.query, detail, req: e.req, model: config.model, effort: config.effort })), "generated");
          if (!checked.ok) {
            log.report(`- 🚫 ${e.query} (${id}): 出力ゲートで除外（${checked.reason}）`);
            push({ status: "rejected", message: "判定結果が公開基準を満たしませんでした", rejectKind: "output_gate" });
            continue;
          }
        }
      }
      // 製品を特定できず（FAMICに無く）AIも特定できていない場合は公開しない。
      // AI の当初の判定で見る（決定的ルールが使用NGに直すと、表記ミスの入力が誤って掲載されるため）。
      // 農薬以外の資材が成分の非公表で判定不能になった場合は、製品を特定できているので公開する
      const aiCategory = checked.verdict.product.materialCategory;
      const aiPesticideSide = aiCategory === undefined || isPesticideSide(aiCategory);
      if (!detail && (checked.verdict.product.identified === false || (checked.verdict.verdict === "判定不能" && aiPesticideSide))) {
        log.report(`- 🚫 ${e.query} (${id}): 製品を特定できないため公開しない`);
        push({ status: "rejected", message: "製品を特定できませんでした", rejectKind: "unidentified" });
        continue;
      }
      // 決定的ルール（区分ごとの基準・毒物・劇物、除草剤、くん蒸剤、川リスク高など）は AI の判定より優先する
      const decision = decideVerdict(detail, checked.verdict, { crops: e.req?.crops });
      if (decision.override) {
        log.report(`- ⚖️ ${e.query} (${id}): 基準により「${VERDICT_LABEL[decision.override.to]}」に補正（${decision.override.reason}）`);
      }
      const verdict = decision.verdict;
      if (!detail && verdict.verdict === "判定不能" && isPesticideSide(categoryOf(verdict))) {
        log.report(`- 🚫 ${e.query} (${id}): 未登録かつ判定不能のため公開しない`);
        push({ status: "rejected", message: "製品を特定できませんでした", rejectKind: "unidentified" });
        continue;
      }

      const out: VerdictFile = {
        id,
        query: e.query,
        generatedAt: clock.now().toISOString(),
        model: config.model,
        criteriaVersion: CRITERIA_VERSION,
        detail,
        verdict,
      };
      await store.write(id, out);
      log.report(`- ✅ ${e.query} (${id}): ${verdict.verdict}`);
      push({ status: "generated", id, name: verdict.product.name, verdict: verdict.verdict, category: categoryOf(verdict) });
      generated++;
    } catch (err) {
      log.report(`- ❌ ${e.query} (${id}): ${errMessage(err)}`);
      push({ status: "failed", id, message: errMessage(err) });
      failed++;
    }
  }

  log.report(`\n生成 ${generated} 件 / 失敗 ${failed} 件`);
  return { results, generated, failed };
}
