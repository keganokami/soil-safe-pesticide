import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanText, findNgWord } from "../../src/domain/text";
import { loadFixture } from "../helpers";

test("cleanText keeps comparison signs", () => {
  assert.equal(cleanText("Koc < 500、LC50 > 100", 100), "Koc < 500、LC50 > 100");
});

test("cleanText strips real tags and comments", () => {
  assert.equal(cleanText("<b>太字</b>", 100), "太字");
  assert.equal(cleanText("<script>x</script>y", 100), "xy");
  assert.equal(cleanText("<!-- c -->a", 100), "a");
});

test("cleanText removes control characters, slices, and handles non-strings", () => {
  assert.equal(cleanText("a\u0000b​c\u007Fd", 100), "abcd");
  assert.equal(cleanText("abcdef", 3), "abc");
  assert.equal(cleanText(123, 10), "");
  assert.equal(cleanText(undefined, 10), "");
});

test("findNgWord catches slurs inside running text", () => {
  for (const t of ["このキチガイが", "ガイジは", "レイプされた", "セックスを", "ちんこを", "ニガーども", "クソニガー"]) {
    assert.notEqual(findNgWord(t, "output"), null, t);
    assert.notEqual(findNgWord(t, "input"), null, t);
  }
  assert.notEqual(findNgWord("おっぱいを見せて", "input"), null);
  assert.notEqual(findNgWord("お前死ね", "input"), null);
  assert.equal(findNgWord("fuck you", "output"), "fuck");
  assert.equal(findNgWord("ニガー"), "ニガー");
});

test("findNgWord catches spaced and hiragana variants", () => {
  for (const t of ["にがー", "ニ ガー", "あいつはニガーだ", "ニガーども"]) assert.notEqual(findNgWord(t, "output"), null, t);
});

test("findNgWord leaves ordinary pesticide words alone", () => {
  for (const t of [
    "マンコゼブ水和剤", "ジマンダイセン", "ミニガーデン", "ミニガーベラ", "ハダニが発生", "ダニガード", "マダニガード", "ニガウリ", "にがり", "コナダニ", "ダニ類に効く", "ハダニ ガーベラ", "ハダニ・ガーベラ", "コナダニ ガーデン", "ダニガー",
  ]) {
    assert.equal(findNgWord(t, "output"), null, t);
    assert.equal(findNgWord(t, "input"), null, t);
  }
});

test("a benign word does not hide a slur next to it", () => {
  assert.notEqual(findNgWord("マンコゼブ ちんこ", "output"), null);
});

test("fixture 24213 output is not flagged", () => {
  assert.equal(findNgWord(JSON.stringify(loadFixture("24213").verdict), "output"), null);
});
