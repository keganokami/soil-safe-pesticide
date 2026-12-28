import { spawn } from "node:child_process";
import type { AgentRequest, AgentRunner } from "../application/ports";

/**
 * claude -p の引数。使用量を抑えるため、調査に要らないものを読ませない:
 * - --system-prompt: Claude Code 本体の説明（コーディング用）を、判定の指示で置き換える
 * - --tools: 道具を検索とページ閲覧だけにする（ほかの道具の定義を送らない。ファイルやコマンドにも触れない）
 * - --setting-sources "": 手元で動かしたときに、個人の設定や CLAUDE.md を読み込まない
 */
export function buildClaudeArgs(req: AgentRequest): string[] {
  return [
    "-p",
    "--model", req.model,
    ...(req.effort ? ["--effort", req.effort] : []),
    "--output-format", "json",
    "--json-schema", JSON.stringify(req.schema),
    "--system-prompt", req.system,
    "--tools", "WebSearch,WebFetch",
    "--allowedTools", "WebSearch", "WebFetch",
    "--strict-mcp-config",
    "--setting-sources", "",
    "--max-turns", String(req.maxTurns),
  ];
}

type CliResult = {
  is_error?: boolean;
  structured_output?: unknown;
  subtype?: string;
  result?: unknown;
  num_turns?: number;
  duration_ms?: number;
  total_cost_usd?: number;
};

/** 使用量の1行（プランの枠から引かれるので請求額ではない。モデルや Effort を比べる目安） */
export function usageLine(req: AgentRequest, r: CliResult): string {
  const cost = typeof r.total_cost_usd === "number" ? `$${r.total_cost_usd.toFixed(3)}相当` : "不明";
  return `  使用量: ${req.model}${req.effort ? `（${req.effort}）` : ""} ${cost}・${r.num_turns ?? "?"}ターン・${Math.round((r.duration_ms ?? 0) / 1000)}秒`;
}

/** claude -p を起動して structured_output を返す */
export function createClaudeCliRunner(opts: { cwd: string; timeoutMs: number; onUsage?: (line: string) => void }): AgentRunner {
  return {
    run(req: AgentRequest): Promise<unknown> {
      return new Promise((resolvePromise, reject) => {
        const child = spawn("claude", buildClaudeArgs(req), {
          cwd: opts.cwd,
          // 1件は数分で終わるので、割高な1時間のキャッシュではなく5分のものを使う
          env: { ...process.env, FORCE_PROMPT_CACHING_5M: "1" },
          stdio: ["pipe", "pipe", "pipe"],
        });
        let stdout = "";
        let stderr = "";
        const timer = setTimeout(() => {
          child.kill("SIGTERM");
          reject(new Error("claude がタイムアウトしました"));
        }, opts.timeoutMs);
        // マルチバイト文字がチャンク境界で壊れないよう文字列としてデコード
        child.stdout.setEncoding("utf8");
        child.stderr.setEncoding("utf8");
        child.stdout.on("data", (d: string) => (stdout += d));
        child.stderr.on("data", (d: string) => (stderr += d));
        child.on("error", reject);
        child.on("close", (code) => {
          clearTimeout(timer);
          try {
            const res = JSON.parse(stdout) as CliResult;
            opts.onUsage?.(usageLine(req, res));
            if (res.is_error || !res.structured_output) {
              throw new Error(`claude error (exit ${code}): ${res.subtype ?? ""} ${String(res.result ?? "").slice(0, 300)}`);
            }
            resolvePromise(res.structured_output);
          } catch (err) {
            reject(err instanceof SyntaxError ? new Error(`claude 出力を解析できません (exit ${code}): ${stderr.slice(0, 500)}`) : err);
          }
        });
        child.stdin.end(req.prompt);
      });
    },
  };
}
