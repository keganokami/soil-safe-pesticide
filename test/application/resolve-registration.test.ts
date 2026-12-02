import { test } from "node:test";
import assert from "node:assert/strict";
import { isDifferentVariant, resolveRegistration } from "../../src/application/resolve-registration";
import { makeDetail } from "../helpers";
import { fakeRegistrations } from "../fakes";

const cand = (no: string, name: string) => ({ registrationNumber: no, type: "殺虫剤", name, toxicity: "普通物", url: "" });

test("isDifferentVariant: 依頼に無い「殺虫剤入り」などが付いた候補は別の製品", () => {
  assert.equal(isDifferentVariant("ハイポネックス原液", "ハイポネックス原液 殺虫剤入り"), true);
  assert.equal(isDifferentVariant("マグァンプK", "マグァンプK 殺虫剤入り"), true);
  assert.equal(isDifferentVariant("ハイポネックス原液 殺虫剤入り", "ハイポネックス原液 殺虫剤入り"), false);
  assert.equal(isDifferentVariant("ダコニール", "ダコニール1000"), false);
  assert.equal(isDifferentVariant("ベニカX", "ベニカXファインスプレー"), false);
});

test("resolveRegistration: 候補1件でも別の製品なら選ばず未登録として扱う（肥料を殺虫剤入りの農薬と取り違えない）", async () => {
  const d = makeDetail({});
  d.registrationNumber = "23685";
  const repo = fakeRegistrations({ candidates: [cand("23685", "ハイポネックス原液 殺虫剤入り")], details: { "23685": d } });
  const r = await resolveRegistration({ query: "ハイポネックス原液", regNo: null }, repo, () => "abcdef0123456789");
  assert.equal(r.kind, "unregistered");
  // 同じ語を含む依頼なら選ぶ
  const r2 = await resolveRegistration({ query: "ハイポネックス原液 殺虫剤入り", regNo: null }, repo, () => "abcdef0123456789");
  assert.equal(r2.kind, "found");
  // 別の製品を示す語が無い1件は従来どおり選ぶ
  const repo3 = fakeRegistrations({ candidates: [cand("16823", "ダコニール1000")], details: { "16823": { ...d, registrationNumber: "16823" } } });
  assert.equal((await resolveRegistration({ query: "ダコニール", regNo: null }, repo3, () => "x")).kind, "found");
});
