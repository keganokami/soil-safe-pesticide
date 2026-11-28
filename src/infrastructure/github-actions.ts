import { appendFileSync } from "node:fs";

/** GitHub Actions のステップ出力（GITHUB_OUTPUT）に書く */
export function setOutput(key: string, value: unknown): void {
  const out = process.env.GITHUB_OUTPUT;
  if (out) appendFileSync(out, `${key}=${String(value).replace(/[\r\n]/g, " ")}\n`);
}

/** 実行サマリー（GITHUB_STEP_SUMMARY）に追記する */
export function appendStepSummary(markdown: string): void {
  const f = process.env.GITHUB_STEP_SUMMARY;
  if (f) appendFileSync(f, markdown);
}
