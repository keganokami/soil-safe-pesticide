/**
 * 判定JSONの生成スクリプト（GitHub Actions から実行）。依存の組み立て（composition root）だけを行う。
 *
 *   対象 = data/products.txt（管理者が書くリスト） ∪ data/requests/*.json（Issue からの依頼）
 *   処理の中身は src/application/generate-verdicts.ts:
 *   ① 入力ゲート → FAMIC → ② 対象判定ゲート → Claude Code で調査 → ③ 出力ゲート → 決定的ルール → 保存
 *
 * 環境変数:
 *   CLAUDE_CODE_OAUTH_TOKEN  Claude Code の認証（`claude setup-token` で発行。Max/Pro プラン）
 *   MAX_PER_RUN   1回で生成する最大件数（1〜50、既定 10）
 *   STALE_DAYS    この日数より古い判定は作り直す（1〜3650、既定 90）。判定基準の版が古いものも作り直す
 *   ONLY          指定した商品名だけを強制的に生成（カンマ区切り）
 *   RESULT_FILE   生成結果を JSON で書き出す先（Issue への返信用）
 *   CLAUDE_MODEL  判定モデル（既定 claude-opus-5-5）
 *   CLAUDE_EFFORT 判定モデルの考える深さ（low〜max、既定 medium。low は検索せずに答えることがあるので使わない）
 *   GATE_MODEL    対象判定ゲートのモデル（既定 claude-haiku-5-5）
 */
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseRunConfig } from "../src/application/config.ts";
import { generateVerdicts } from "../src/application/generate-verdicts.ts";
import { createClaudeCliRunner } from "../src/infrastructure/claude-cli.ts";
import { createFamicRepository } from "../src/infrastructure/famic.ts";
import { createFsRequestSource } from "../src/infrastructure/fs-request-source.ts";
import { createFsVerdictStore } from "../src/infrastructure/fs-verdict-store.ts";
import { appendStepSummary } from "../src/infrastructure/github-actions.ts";
import { createConsoleLogger, sha1Hex, systemClock } from "../src/infrastructure/runtime.ts";

const TIMEOUT_MS = 15 * 60 * 1000;

async function main() {
  const config = parseRunConfig(process.env);
  const root = process.cwd();
  const workdir = await mkdtemp(path.join(tmpdir(), "soil-judge-")); // リポジトリを読ませないため空ディレクトリで実行
  const log = createConsoleLogger();
  const { results, generated, failed } = await generateVerdicts(
    {
      registrations: createFamicRepository(),
      agent: createClaudeCliRunner({ cwd: workdir, timeoutMs: TIMEOUT_MS, onUsage: (line) => log.progress(line) }),
      store: createFsVerdictStore({
        verdictDir: path.join(root, "public/data/verdicts"),
        indexFile: path.join(root, "public/data/index.json"),
      }),
      requests: createFsRequestSource({
        productsFile: path.join(root, "data/products.txt"),
        requestsDir: path.join(root, "data/requests"),
      }),
      clock: systemClock,
      log,
      sha1Hex,
    },
    config,
  );
  const resultFile = process.env.RESULT_FILE;
  if (resultFile) await writeFile(resultFile, JSON.stringify(results, null, 2));
  appendStepSummary(`## 判定JSONの生成結果\n\n${log.lines.join("\n")}\n`);
  if (failed > 0 && generated === 0) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
