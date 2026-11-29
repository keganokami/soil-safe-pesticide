import { test } from "node:test";
import assert from "node:assert/strict";
import { generateVerdicts } from "../../src/application/generate-verdicts";
import { parseRunConfig } from "../../src/application/config";
import { CRITERIA_VERSION } from "../../src/domain/criteria/version";
import { clone, loadFixture, makeDetail } from "../helpers";
import { NOW, fakeAgent, fakeLogger, fakeRegistrations, fakeRequests, fakeStore, makeDeps } from "../fakes";

const base = loadFixture("24181");
const config = (env: Record<string, string> = {}) => parseRunConfig(env);
const day = 86400_000;
const freshFile = () => ({ ...clone(base), generatedAt: new Date(NOW.getTime() - day).toISOString(), criteriaVersion: CRITERIA_VERSION });

test("fresh verdict is skipped without calling the agent", async () => {
  const { store } = fakeStore({ "24181": freshFile() });
  const { agent, calls } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(
    makeDeps({ agent, store, registrations: fakeRegistrations({ details: { "24181": base.detail! } }), requests: fakeRequests({ products: [{ name: "ロハピ", reg: "24181" }] }) }),
    config(),
  );
  assert.equal(r.results[0].status, "skipped");
  assert.equal(calls.length, 0);
});

test("ONLY forces regeneration and repairs a corrupt file", async () => {
  const { store, files, corrupt } = fakeStore({ "24181": freshFile() });
  corrupt.add("24181");
  const { agent, calls } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(
    makeDeps({ agent, store, registrations: fakeRegistrations({ details: { "24181": base.detail! } }), requests: fakeRequests({ products: [{ name: "ロハピ", reg: "24181" }] }) }),
    config({ ONLY: "ロハピ", FORCE: "true" }),
  );
  assert.equal(r.results[0].status, "generated");
  assert.equal(calls.length, 1);
  assert.ok(files.has("24181"));
});

test("a corrupt file without ONLY is regenerated, not fatal", async () => {
  const { store, corrupt } = fakeStore();
  corrupt.add("24181");
  const { agent } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(
    makeDeps({ agent, store, registrations: fakeRegistrations({ details: { "24181": base.detail! } }), requests: fakeRequests({ products: [{ name: "ロハピ", reg: "24181" }] }) }),
    config(),
  );
  assert.equal(r.results[0].status, "generated");
});

test("maker narrows ambiguous candidates; no gate when FAMIC detail exists", async () => {
  const cand = (no: string) => ({ registrationNumber: no, type: "殺虫剤", name: "テスト乳剤", toxicity: "普通物", url: "" });
  const d1 = makeDetail({ basic: { 登録者: "アルファ株式会社" } });
  const d2 = makeDetail({ basic: { 登録者: "ベータ株式会社" } });
  d1.registrationNumber = "111";
  d2.registrationNumber = "222";
  const { store, files } = fakeStore();
  const { agent, calls } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(
    makeDeps({
      agent,
      store,
      registrations: fakeRegistrations({ candidates: [cand("111"), cand("222")], details: { "111": d1, "222": d2 } }),
      requests: fakeRequests({ requests: [{ name: "テスト乳剤", maker: "ベータ", issue: 5 }] }),
    }),
    config(),
  );
  assert.equal(r.results[0].status, "generated");
  assert.equal(r.results[0].id, "222");
  assert.ok(files.has("222"));
  assert.deepEqual(calls.map((c) => c.kind), ["verdict"]);
});

test("without FAMIC detail the gate runs first; 対象外 is rejected", async () => {
  const { store } = fakeStore();
  const { agent, calls } = fakeAgent({ verdict: () => base.verdict, gate: { category: "対象外", officialName: "", reason: "無関係" } });
  const r = await generateVerdicts(makeDeps({ agent, store, requests: fakeRequests({ products: [{ name: "なにか" }] }) }), config());
  assert.equal(r.results[0].status, "rejected");
  assert.deepEqual(calls.map((c) => c.kind), ["gate"]);
});

test("registered product with 劇物 is overridden to 不可 and logged", async () => {
  const detail = makeDetail({ basic: { 製剤毒性: "劇物" }, rows: [{ 希釈倍数: "1000倍" }] });
  detail.registrationNumber = "333";
  const ok = clone(base.verdict);
  ok.verdict = "許可";
  const { store, files } = fakeStore();
  const log = fakeLogger();
  const { agent } = fakeAgent({ verdict: () => ok });
  const r = await generateVerdicts(
    makeDeps({ agent, store, log, registrations: fakeRegistrations({ details: { "333": detail } }), requests: fakeRequests({ products: [{ name: "テスト", reg: "333" }] }) }),
    config(),
  );
  assert.equal(r.results[0].verdict, "不可");
  assert.ok(log.lines.some((l) => l.includes("⚖️")));
  assert.equal((files.get("333") as { verdict: { verdict: string } }).verdict.verdict, "不可");
});

test("unregistered and 判定不能 is rejected as unidentified", async () => {
  const v = clone(base.verdict);
  v.verdict = "判定不能";
  const { store, files } = fakeStore();
  const { agent, calls } = fakeAgent({ verdict: () => v });
  const r = await generateVerdicts(makeDeps({ agent, store, requests: fakeRequests({ products: [{ name: "なにか" }] }) }), config());
  assert.equal(r.results[0].status, "rejected");
  assert.equal(r.results[0].rejectKind, "unidentified");
  assert.deepEqual(calls.map((c) => c.kind), ["gate", "verdict"]);
  assert.equal(files.size, 0);
});

test("written file carries criteriaVersion, model and generatedAt", async () => {
  const { store, files } = fakeStore();
  const { agent } = fakeAgent({ verdict: () => base.verdict });
  await generateVerdicts(
    makeDeps({ agent, store, registrations: fakeRegistrations({ details: { "24181": base.detail! } }), requests: fakeRequests({ products: [{ name: "ロハピ", reg: "24181" }] }) }),
    config({ CLAUDE_MODEL: "m-test" }),
  );
  const f = files.get("24181") as { criteriaVersion: number; model: string; generatedAt: string };
  assert.equal(f.criteriaVersion, CRITERIA_VERSION);
  assert.equal(f.model, "m-test");
  assert.equal(f.generatedAt, NOW.toISOString());
});

test("MAX_PER_RUN stops after the limit", async () => {
  const { store } = fakeStore();
  const { agent } = fakeAgent({ verdict: () => base.verdict });
  const details = { "1": makeDetail(), "2": makeDetail() };
  const r = await generateVerdicts(
    makeDeps({ agent, store, registrations: fakeRegistrations({ details }), requests: fakeRequests({ products: [{ name: "A", reg: "1" }, { name: "B", reg: "2" }] }) }),
    config({ MAX_PER_RUN: "1" }),
  );
  assert.equal(r.generated, 1);
  assert.equal(r.results.length, 1);
});

const reqSrc = (extra: { products?: { name: string; reg?: string }[] } = {}) =>
  fakeRequests({ products: extra.products, requests: [{ name: "ロハピ", reg: "24181", issue: 7 }] });
const regs = () => fakeRegistrations({ details: { "24181": base.detail! } });

test("REQUEST_ISSUE with a fresh verdict → skipped, issue recorded, no agent calls", async () => {
  const { store } = fakeStore({ "24181": freshFile() });
  const { agent, calls } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(makeDeps({ agent, store, registrations: regs(), requests: reqSrc() }), config({ REQUEST_ISSUE: "7" }));
  assert.equal(r.results.length, 1);
  assert.equal(r.results[0].status, "skipped");
  assert.equal(r.results[0].issue, 7);
  assert.equal(calls.length, 0);
});

test("ONLY without FORCE does not regenerate a fresh verdict", async () => {
  const { store } = fakeStore({ "24181": freshFile() });
  const { agent, calls } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(makeDeps({ agent, store, registrations: regs(), requests: reqSrc() }), config({ ONLY: "ロハピ" }));
  assert.equal(r.results[0].status, "skipped");
  assert.equal(calls.length, 0);
});

test("FORCE with ONLY regenerates; FORCE without ONLY does not", async () => {
  const a = fakeAgent({ verdict: () => base.verdict });
  const r1 = await generateVerdicts(makeDeps({ agent: a.agent, store: fakeStore({ "24181": freshFile() }).store, registrations: regs(), requests: reqSrc() }), config({ ONLY: "ロハピ", FORCE: "true" }));
  assert.equal(r1.results[0].status, "generated");
  assert.equal(a.calls.length, 1);
  const b = fakeAgent({ verdict: () => base.verdict });
  const r2 = await generateVerdicts(makeDeps({ agent: b.agent, store: fakeStore({ "24181": freshFile() }).store, registrations: regs(), requests: reqSrc() }), config({ FORCE: "true" }));
  assert.equal(r2.results[0].status, "skipped");
  assert.equal(b.calls.length, 0);
});

test("REQUEST_ISSUE processes only that request even when products exist", async () => {
  const { store } = fakeStore();
  const { agent } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(
    makeDeps({ agent, store, registrations: fakeRegistrations({ details: { "24181": base.detail!, "1": makeDetail() } }), requests: reqSrc({ products: [{ name: "別の商品", reg: "1" }] }) }),
    config({ REQUEST_ISSUE: "7" }),
  );
  assert.equal(r.results.length, 1);
  assert.equal(r.results[0].query, "ロハピ");
});

test("an older criteriaVersion is regenerated", async () => {
  const old = { ...freshFile(), criteriaVersion: CRITERIA_VERSION - 1 };
  const { store } = fakeStore({ "24181": old });
  const { agent, calls } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(makeDeps({ agent, store, registrations: regs(), requests: reqSrc() }), config());
  assert.equal(r.results[0].status, "generated");
  assert.equal(calls.length, 1);
});

test("rejectKind is set for gate rejection and carries the issue", async () => {
  const { store } = fakeStore();
  const { agent } = fakeAgent({ verdict: () => base.verdict, gate: { category: "対象外", officialName: "", reason: "x" } });
  const r = await generateVerdicts(makeDeps({ agent, store, requests: fakeRequests({ requests: [{ name: "なにか", issue: 9 }] }) }), config());
  assert.equal(r.results[0].rejectKind, "off_topic");
  assert.equal(r.results[0].issue, 9);
});

test("a typo (no FAMIC match, AI says 判定不能) is rejected as unidentified and nothing is written", async () => {
  const v = clone(base.verdict);
  v.verdict = "判定不能";
  v.product.isRegisteredPesticide = false;
  v.product.agentKind = "化学剤";
  const { store, files } = fakeStore();
  const { agent } = fakeAgent({ verdict: () => v });
  const log = fakeLogger();
  const r = await generateVerdicts(makeDeps({ agent, store, log, requests: fakeRequests({ products: [{ name: "ロハビ" }] }) }), config());
  assert.equal(r.results[0].status, "rejected");
  assert.equal(r.results[0].rejectKind, "unidentified");
  assert.equal(files.size, 0);
  assert.ok(!log.lines.some((l) => l.includes("農薬登録が無い")));
});

test("a typo with no FAMIC match but an AI-identified registration number is re-resolved to that number", async () => {
  const { store, files } = fakeStore();
  const { agent, calls } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(
    makeDeps({ agent, store, registrations: fakeRegistrations({ candidates: [], details: { "24181": base.detail! } }), requests: fakeRequests({ products: [{ name: "ろはぴい" }] }) }),
    config(),
  );
  assert.equal(r.results[0].status, "generated");
  assert.equal(r.results[0].id, "24181");
  assert.deepEqual([...files.keys()], ["24181"]);
  // ゲート → 番号なしの判定 → 登録情報つきの判定し直し
  assert.deepEqual(calls.map((c) => c.kind), ["gate", "verdict", "verdict"]);
  assert.ok(files.get("24181") && (files.get("24181") as { detail: unknown }).detail);
});

test("a typo that resolves to an already-judged product points to the existing verdict", async () => {
  const { store, files } = fakeStore({ "24181": freshFile() });
  const { agent, calls } = fakeAgent({ verdict: () => base.verdict });
  const r = await generateVerdicts(
    makeDeps({ agent, store, registrations: fakeRegistrations({ candidates: [], details: { "24181": base.detail! } }), requests: fakeRequests({ products: [{ name: "ろはぴい" }] }) }),
    config(),
  );
  assert.equal(r.results[0].status, "skipped");
  assert.equal(r.results[0].id, "24181");
  assert.deepEqual([...files.keys()], ["24181"]);
  assert.equal(calls.filter((c) => c.kind === "verdict").length, 1);
});
