import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AXES, DILUTION_CAUTIONS, INDICATORS, JUDGING_STEPS, PREREQUISITES, READY_TO_USE_CAUTIONS, REQUIRED_CAUTIONS, SCENE, VERDICT_RULES,
} from "../../src/domain/criteria/text";

test("resident-facing criteria texts avoid the internal terms 許可/不可", () => {
  const text = JSON.stringify([
    SCENE, PREREQUISITES, AXES, VERDICT_RULES.map((r) => [r.scope, r.when]), REQUIRED_CAUTIONS, DILUTION_CAUTIONS,
    READY_TO_USE_CAUTIONS, INDICATORS, JUDGING_STEPS,
  ]);
  assert.equal(/(?<!使用)許可|不可(?![欠能])/.exec(text), null);
});
