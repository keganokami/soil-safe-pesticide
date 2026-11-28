import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
type Layer = "domain" | "application" | "infrastructure" | "presentation" | "scripts";

const LAYER_DIRS: Record<Layer, string[]> = {
  domain: ["src/domain"],
  application: ["src/application"],
  infrastructure: ["src/infrastructure"],
  presentation: ["src/presentation", "src/app"],
  scripts: ["scripts"],
};

const ALLOWED: Record<Layer, Layer[]> = {
  domain: ["domain"],
  application: ["domain", "application"],
  infrastructure: ["domain", "application", "infrastructure"],
  presentation: ["domain", "presentation"],
  scripts: ["domain", "application", "infrastructure"],
};

const ALLOWED_PACKAGES: Record<Layer, RegExp[]> = {
  domain: [],
  application: [],
  infrastructure: [/^node:/, /^cheerio$/],
  presentation: [/^react(\/|$)/, /^react-dom(\/|$)/, /^next(\/|$)/],
  scripts: [/^node:/],
};

const TEXT_BANS: Partial<Record<Layer, RegExp>> = {
  domain: /\bprocess\.|\bwindow\.|\bdocument\.|\bfetch\(|\bconsole\./,
  application: /\bprocess\.|\bfetch\(|\bconsole\.|\bnew Date\(|\bDate\.now\b/,
};

const EXT = /\.(ts|tsx|mts|mjs)$/;

function walk(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  if (!existsSync(abs)) return [];
  const out: string[] = [];
  for (const name of readdirSync(abs)) {
    const rel = path.join(dir, name);
    if (statSync(path.join(ROOT, rel)).isDirectory()) out.push(...walk(rel));
    else if (EXT.test(name)) out.push(rel);
  }
  return out;
}

/** import/export from・import()・require()・import x = require() の指定先を取り出す。dynamic はリテラル以外を null で返す */
export function extractSpecifiers(src: string): (string | null)[] {
  const out: (string | null)[] = [];
  const literal = [
    /\bfrom\s*["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /^\s*import\s+["']([^"']+)["']/gm,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const re of literal) for (const m of src.matchAll(re)) out.push(m[1]);
  // リテラルでない動的 import / require（テンプレート文字列・変数）は検査できないので null
  const dynamic = /\b(?:import|require)\s*\(\s*(?!["'][^"'`]*["']\s*\))/g;
  out.push(...[...src.matchAll(dynamic)].map(() => null));
  return out;
}

function layerOf(abs: string): Layer | null {
  const rel = path.relative(ROOT, abs).split(path.sep).join("/");
  for (const [layer, dirs] of Object.entries(LAYER_DIRS) as [Layer, string[]][]) {
    if (dirs.some((d) => rel === d || rel.startsWith(`${d}/`))) return layer;
  }
  return null;
}

for (const layer of Object.keys(LAYER_DIRS) as Layer[]) {
  test(`layer rules: ${layer}`, () => {
    const errors: string[] = [];
    for (const file of LAYER_DIRS[layer].flatMap(walk)) {
      const src = readFileSync(path.join(ROOT, file), "utf8");
      for (const spec of extractSpecifiers(src)) {
        if (spec === null) {
          errors.push(`${file}: non-literal dynamic import/require`);
          continue;
        }
        if (spec.startsWith("@/") && layer !== "presentation") {
          errors.push(`${file} → ${spec} (@/ alias is only for presentation)`);
          continue;
        }
        if (spec.startsWith(".") || spec.startsWith("@/")) {
          const abs = spec.startsWith(".") ? path.resolve(path.dirname(path.join(ROOT, file)), spec) : path.join(ROOT, "src", spec.slice(2));
          const target = layerOf(abs);
          if (!target) errors.push(`${file} → ${spec} (unknown layer)`);
          else if (!ALLOWED[layer].includes(target)) errors.push(`${file} → ${spec} (${layer} must not import ${target})`);
        } else if (!ALLOWED_PACKAGES[layer].some((re) => re.test(spec))) {
          errors.push(`${file} → ${spec} (package not allowed in ${layer})`);
        }
      }
      const ban = TEXT_BANS[layer];
      if (ban && ban.test(src)) errors.push(`${file}: banned API (${ban})`);
    }
    assert.deepEqual(errors, []);
  });
}

test("legacy folders are gone", () => {
  assert.equal(existsSync(path.join(ROOT, "src/lib")), false);
  assert.equal(existsSync(path.join(ROOT, "src/components")), false);
});

test("src has only known layer folders", () => {
  const known = new Set(["domain", "application", "infrastructure", "presentation", "app"]);
  const extra = readdirSync(path.join(ROOT, "src")).filter((n) => !known.has(n));
  assert.deepEqual(extra, []);
});

test("specifier extractor", () => {
  const src = [
    'import a from "./a";',
    'export { b } from "../b";',
    'import "./side";',
    'const c = await import("./c");',
    'const d = require("node:fs");',
    'import e = require("./e");',
    "const f = await import(`./x/${name}`);",
    "const g = await import(name);",
    "const h = require(path);",
  ].join("\n");
  const got = extractSpecifiers(src);
  for (const s of ["./a", "../b", "./side", "./c", "node:fs", "./e"]) assert.ok(got.includes(s), s);
  assert.equal(got.filter((s) => s === null).length, 3);
});
