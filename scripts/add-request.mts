// ① 入力ゲート（Issue 受付）
// Issue フォームの本文から商品名などを取り出して検査し、合格なら data/requests/<issue>.json に保存する。
// 1 Issue = 1 ファイルなので、同時に複数の Issue が来ても git の競合が起きない。
// GitHub Actions の出力: query（商品名。空なら不受理）, reject_reason, reject_kind, masked（個人情報らしい内容を伏せ字にした）
// masked のときは、受付票を書き換えるための題名と本文を masked-issue.json に書き出す
import { writeFileSync } from "node:fs";
import path from "node:path";
import { intakeIssue, issueTextOf } from "../src/domain/request.ts";
import { createFsRequestSource } from "../src/infrastructure/fs-request-source.ts";
import { setOutput } from "../src/infrastructure/github-actions.ts";

const intake = intakeIssue({
  body: process.env.ISSUE_BODY ?? "",
  title: process.env.ISSUE_TITLE ?? "",
  issue: Number(process.env.ISSUE_NUMBER ?? 0),
});

if (!intake.ok) {
  console.log(`不受理: ${intake.reason}`);
  setOutput("query", "");
  setOutput("reject_reason", intake.reason);
  setOutput("reject_kind", intake.kind);
} else {
  const root = process.cwd();
  const source = createFsRequestSource({
    productsFile: path.join(root, "data/products.txt"),
    requestsDir: path.join(root, "data/requests"),
  });
  await source.save(intake.info);
  console.log("受付:", intake.info);
  setOutput("query", intake.info.name);
  if (intake.masked) {
    console.log("個人情報らしい内容を伏せ字にしました。受付票を書き換えます");
    writeFileSync(path.join(root, "masked-issue.json"), JSON.stringify(issueTextOf(intake.info)));
  }
  setOutput("masked", intake.masked ? "true" : "false");
}
