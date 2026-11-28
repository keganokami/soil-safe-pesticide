// 実際に公開されているデータ（週次の再生成で変わる）が、画面の検査を通ることを確認する。
// 凍結した fixtures を使うテスト（legacy-data.test.ts）とは分けている。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { isVerdictFile } from "../src/domain/published";

const root = process.cwd();

test("live public verdicts pass isVerdictFile", () => {
  const dir = path.join(root, "public/data/verdicts");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
    assert.ok(isVerdictFile(JSON.parse(readFileSync(path.join(dir, f), "utf8"))), f);
  }
});
