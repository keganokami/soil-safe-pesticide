import { test } from "node:test";
import assert from "node:assert/strict";
import { isDilutedProduct, isReadyToUseSpray } from "../../src/domain/registration";
import { loadFixture, makeDetail } from "../helpers";

const rtu = (form: string, rows: Record<string, string>[]) => isReadyToUseSpray(makeDetail({ basic: { 剤型: form }, rows }));

test("null is not RTU", () => assert.equal(isReadyToUseSpray(null), false));

test("fixtures", () => {
  for (const id of ["22506", "24181"]) assert.equal(isReadyToUseSpray(loadFixture(id).detail), true, id);
  for (const id of ["21501", "22801", "23478", "24213", "4962"]) assert.equal(isReadyToUseSpray(loadFixture(id).detail), false, id);
});

test("RTU table cases", () => {
  assert.equal(rtu("水和剤", [{ 希釈倍数: " 原液 ", 使用方法: "散布" }]), true);
  assert.equal(rtu("水和剤", [{ 希釈倍数: "原液~10倍", 使用方法: "散布" }]), false);
  assert.equal(rtu("水和剤", [{ 希釈倍数: "原液", 使用方法: "散布" }, { 希釈倍数: "1000倍", 使用方法: "散布" }]), false);
  assert.equal(rtu("液剤", [{ 使用方法: "希釈せずそのまま散布する。" }]), true);
  assert.equal(rtu("液剤", [{ 希釈倍数: "-", 使用方法: "そのまま散布" }]), true);
  assert.equal(rtu("液剤", [{ 使用方法: "散布" }]), false);
  assert.equal(rtu("液剤", [{ 希釈倍数: "原液", 使用方法: "塗布" }]), false);
  assert.equal(rtu("粒剤", [{ 希釈倍数: "原液", 使用方法: "散布" }]), false);
  assert.equal(rtu("ペースト剤", [{ 希釈倍数: "原液", 使用方法: "散布" }]), false);
  assert.equal(rtu("エアゾル剤", []), true);
  assert.equal(rtu("エアゾール剤", []), true);
  assert.equal(rtu("液剤", []), false);
});

test("isDilutedProduct", () => {
  assert.equal(isDilutedProduct(null), false);
  assert.equal(isDilutedProduct(makeDetail({ basic: { 剤型: "乳剤" }, rows: [{ 希釈倍数: "1000倍" }] })), true);
  assert.equal(isDilutedProduct(makeDetail({ basic: { 剤型: "粒剤" }, rows: [{ 希釈倍数: "1000倍" }] })), false);
  assert.equal(isDilutedProduct(makeDetail({ basic: { 剤型: "液剤" }, rows: [{ 希釈倍数: "原液" }] })), false);
});
