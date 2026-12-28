import { test } from "node:test";
import assert from "node:assert/strict";
import { buildClaudeArgs, usageLine } from "../src/infrastructure/claude-cli";

const req = { system: "判定の指示", prompt: "x", schema: { type: "object" }, model: "claude-opus-5-5", maxTurns: 40 };
const valueOf = (args: string[], flag: string) => args[args.indexOf(flag) + 1];

test("使える道具は検索とページ閲覧だけ。本体の説明は判定の指示に置き換える", () => {
  const args = buildClaudeArgs(req);
  assert.equal(valueOf(args, "--tools"), "WebSearch,WebFetch");
  assert.equal(valueOf(args, "--system-prompt"), "判定の指示");
  assert.equal(valueOf(args, "--setting-sources"), "");
  assert.ok(args.includes("--strict-mcp-config"));
  assert.ok(!args.includes("--append-system-prompt"));
});

test("Effort は指定したときだけ渡す", () => {
  assert.ok(!buildClaudeArgs(req).includes("--effort"));
  assert.equal(valueOf(buildClaudeArgs({ ...req, effort: "medium" }), "--effort"), "medium");
});

test("使用量の1行", () => {
  assert.equal(usageLine({ ...req, effort: "medium" }, { total_cost_usd: 0.4204, num_turns: 7, duration_ms: 61400 }), "  使用量: claude-opus-5-5（medium） $0.420相当・7ターン・61秒");
  assert.match(usageLine(req, {}), /不明/);
});
