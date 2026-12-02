import { test } from "node:test";
import assert from "node:assert/strict";
import { publishIndex } from "../../src/application/publish-index";
import { FIXTURE_IDS, clone, loadFixture } from "../helpers";
import { fakeStore } from "../fakes";

test("all fixtures are published, sorted, with criteriaVersion", async () => {
  const { store, getIndex } = fakeStore(Object.fromEntries(FIXTURE_IDS.map((id) => [id, loadFixture(id)])));
  const { index, rejected } = await publishIndex(store, { rewrite: false });
  assert.equal(index.length, FIXTURE_IDS.length);
  assert.deepEqual(rejected, []);
  assert.deepEqual(getIndex(), index);
  assert.equal(index.find((e) => e.id === "24213")?.criteriaVersion, 4);
});

test("bad files are rejected; rewrite removes them", async () => {
  const bad = clone(loadFixture("24181"));
  bad.id = "999";
  const { store, files } = fakeStore({ "24181": bad, "not-an-id": {} });
  const { index, rejected } = await publishIndex(store, { rewrite: true });
  assert.equal(index.length, 0);
  assert.equal(rejected.length, 2);
  assert.equal(files.size, 0);
});

test("invalid criteriaVersion is dropped to the default", async () => {
  const f = { ...clone(loadFixture("24181")), criteriaVersion: "x" as unknown as number };
  const { store } = fakeStore({ "24181": f });
  const { index } = await publishIndex(store, { rewrite: false });
  assert.equal(index[0].criteriaVersion, 1);
});

test("index.json の各項目に keywords（40語以内）と purposes が付く", async () => {
  const { store } = fakeStore(Object.fromEntries(FIXTURE_IDS.map((id) => [id, loadFixture(id)])));
  const { index } = await publishIndex(store, { rewrite: false });
  for (const e of index) {
    assert.ok(Array.isArray(e.purposes) && e.purposes.length > 0, e.id);
    assert.ok((e.keywords ?? []).length <= 40, e.id);
  }
  assert.ok(index.find((e) => e.id === "22506")?.keywords?.includes("うどんこ病"));
});
