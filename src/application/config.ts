import { normalizeName } from "../domain/registration";
import { EFFORTS, type Effort } from "./ports";

export type RunConfig = {
  maxPerRun: number;
  staleDays: number;
  model: string;
  effort: Effort;
  gateModel: string;
  only: string[];
  force: boolean;
  requestIssue: number | null;
};

function intInRange(raw: string | undefined, fallback: number, min: number, max: number, message: string): number {
  if (raw === undefined || raw === "") return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(message);
  const n = Number(raw);
  if (n < min || n > max) throw new Error(message);
  return n;
}

function parseEffort(raw: string | undefined): Effort {
  const v = raw || "medium";
  const found = EFFORTS.find((e) => e === v);
  if (!found) throw new Error(`CLAUDE_EFFORT は ${EFFORTS.join("・")} のどれかで指定してください`);
  return found;
}

/** 環境変数から実行設定を作る（不正な値は例外） */
export function parseRunConfig(env: Record<string, string | undefined>): RunConfig {
  const requestIssueRaw = env.REQUEST_ISSUE;
  let requestIssue: number | null = null;
  if (requestIssueRaw !== undefined && requestIssueRaw !== "") {
    if (!/^\d+$/.test(requestIssueRaw) || Number(requestIssueRaw) <= 0) throw new Error("REQUEST_ISSUE は正の整数で指定してください");
    requestIssue = Number(requestIssueRaw);
  }
  return {
    maxPerRun: intInRange(env.MAX_PER_RUN, 10, 1, 50, "MAX_PER_RUN は1〜50の整数で指定してください"),
    staleDays: intInRange(env.STALE_DAYS, 90, 1, 3650, "STALE_DAYS は1〜3650の整数で指定してください"),
    model: env.CLAUDE_MODEL || "claude-opus-5-5",
    effort: parseEffort(env.CLAUDE_EFFORT),
    gateModel: env.GATE_MODEL || "claude-haiku-5-5",
    only: (env.ONLY ?? "").split(",").map(normalizeName).filter(Boolean),
    force: env.FORCE === "true" || env.FORCE === "1",
    requestIssue,
  };
}
