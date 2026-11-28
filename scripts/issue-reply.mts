// 生成結果(RESULT_FILE)から Issue への返信本文(reply.md)を作る。
// 出力: outcome = published | ambiguous | rejected | failed
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { buildIssueReply, parseRunResults } from "../src/application/issue-reply.ts";
import { setOutput } from "../src/infrastructure/github-actions.ts";

const resultFile = process.env.RESULT_FILE ?? "";
let results = parseRunResults(null);
try {
  if (existsSync(resultFile)) results = parseRunResults(JSON.parse(readFileSync(resultFile, "utf8")));
} catch {
  results = [];
}

const { outcome, body } = buildIssueReply({
  query: process.env.QUERY ?? "",
  rejectReason: process.env.REJECT_REASON ?? "",
  results,
  siteUrl: process.env.SITE_URL ?? "",
});

writeFileSync("reply.md", body);
setOutput("outcome", outcome);
console.log(outcome, "\n" + body);
