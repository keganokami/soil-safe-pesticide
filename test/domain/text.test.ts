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

test("findNgWord does not match inside longer kana words", () => {
  assert.equal(findNgWord("ハダニが発生", "output"), null);
  assert.equal(findNgWord("ダニガード", "input"), null);
});

test("findNgWord still catches real words", () => {
  assert.equal(findNgWord("ニガー"), "ニガー");
  assert.equal(findNgWord("にがー"), "ニガー");
  assert.notEqual(findNgWord("お前死ね"), null);
  assert.equal(findNgWord("fuck you", "output"), "fuck");
});

test("fixture 24213 output is not flagged", () => {
  assert.equal(findNgWord(JSON.stringify(loadFixture("24213").verdict), "output"), null);
});
