import { test } from "node:test";
import assert from "node:assert/strict";
import type { IndexEntry } from "../../src/domain/published";
import type { Season, VerdictKind } from "../../src/domain/verdict";
import { SEASONAL_MAX, seasonalPicks } from "../../src/presentation/seasonal";

const entry = (id: string, verdict: VerdictKind, seasons?: Season[]): IndexEntry => ({
  id, query: id, name: id, registrationNumber: "", pesticideType: "", verdict, generatedAt: "2026-12-01T00:00:00.000Z", ...(seasons ? { seasons: seasons.map((season) => ({ season, note: `${season}の一言` })) } : {}),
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
  assert.deepEqual(seasonalPicks(index, "春").map((p) => p.entry.id), ["a", "b"]);
  assert.equal(seasonalPicks(index, "春")[0].note, "春の一言");
  assert.deepEqual(seasonalPicks(index, "秋").map((p) => p.entry.id), ["b"]);
  assert.deepEqual(seasonalPicks(index, "冬"), []);
});

test("seasonalPicks: 最大件数で切る（既定8件）", () => {
  const index = Array.from({ length: 12 }, (_, i) => entry(`x${i}`, "許可", ["夏"]));
  assert.equal(SEASONAL_MAX, 8);
  assert.equal(seasonalPicks(index, "夏").length, 8);
  assert.deepEqual(seasonalPicks(index, "夏", 3).map((p) => p.entry.id), ["x0", "x1", "x2"]);
});
