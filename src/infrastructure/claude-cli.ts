import { spawn } from "node:child_process";
import type { AgentRequest, AgentRunner } from "../application/ports";

/** claude -p を起動して structured_output を返す */
export function createClaudeCliRunner(opts: { cwd: string; timeoutMs: number }): AgentRunner {
  return {
    run(req: AgentRequest): Promise<unknown> {
      const args = [
        "-p",
        "--model", req.model,
        "--output-format", "json",
        "--json-schema", JSON.stringify(req.schema),
        "--append-system-prompt", req.system,
        "--allowedTools", "WebSearch", "WebFetch",
        "--disallowedTools", "Bash", "Edit", "Write", "NotebookEdit", "Read", "Glob", "Grep",
        "--strict-mcp-config",
        "--max-turns", String(req.maxTurns),
      ];
      return new Promise((resolvePromise, reject) => {
        const child = spawn("claude", args, { cwd: opts.cwd, env: process.env, stdio: ["pipe", "pipe", "pipe"] });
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
            const res = JSON.parse(stdout) as { is_error?: boolean; structured_output?: unknown; subtype?: string; result?: unknown };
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
