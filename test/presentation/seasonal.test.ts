import { test } from "node:test";
import assert from "node:assert/strict";
import type { IndexEntry } from "../../src/domain/published";
import type { Season, VerdictKind } from "../../src/domain/verdict";
import { SEASONAL_MAX, seasonalPicks } from "../../src/presentation/seasonal";

const entry = (id: string, verdict: VerdictKind, seasons?: Season[]): IndexEntry => ({
  id, query: id, name: id, registrationNumber: "", pesticideType: "", verdict, generatedAt: "2026-12-01T00:00:00.000Z", ...(seasons ? { seasons } : {}),
});

test("seasonalPicks: 季節を含み、使用OK・条件付きOKのものだけ", () => {
  const index = [
    entry("a", "許可", ["春"]),
    entry("b", "条件付き許可", ["春", "秋"]),
    entry("c", "不可", ["春"]),
    entry("d", "判定不能", ["春"]),
    entry("e", "許可", ["夏"]),
    entry("f", "許可"), // 古いデータ
    entry("g", "許可", []),
  ];
  assert.deepEqual(seasonalPicks(index, "春").map((e) => e.id), ["a", "b"]);
  assert.deepEqual(seasonalPicks(index, "秋").map((e) => e.id), ["b"]);
  assert.deepEqual(seasonalPicks(index, "冬"), []);
});

test("seasonalPicks: 最大件数で切る（既定8件）", () => {
  const index = Array.from({ length: 12 }, (_, i) => entry(`x${i}`, "許可", ["夏"]));
  assert.equal(SEASONAL_MAX, 8);
  assert.equal(seasonalPicks(index, "夏").length, 8);
  assert.deepEqual(seasonalPicks(index, "夏", 3).map((e) => e.id), ["x0", "x1", "x2"]);
});
