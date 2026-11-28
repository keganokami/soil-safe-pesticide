// ④ 公開ゲート: public/data/verdicts/*.json を検査し、合格したものだけで index.json を作る。
// ビルド前（prebuild / predev）に毎回実行する。不合格ファイルは公開物から除外する。
import path from "node:path";
import { publishIndex } from "../src/application/publish-index.ts";
import { createFsVerdictStore } from "../src/infrastructure/fs-verdict-store.ts";

const root = process.cwd();
const store = createFsVerdictStore({
  verdictDir: path.join(root, "public/data/verdicts"),
  indexFile: path.join(root, "public/data/index.json"),
});

// CI のビルドでは無害化済みの判定で上書きしたものを配信する（手元の原本は書き換えない）
const { index, rejected } = await publishIndex(store, { rewrite: Boolean(process.env.CI) });
console.log(`index.json: ${index.length} 件を公開${rejected.length ? ` / 除外 ${rejected.length} 件:\n  ${rejected.join("\n  ")}` : ""}`);
