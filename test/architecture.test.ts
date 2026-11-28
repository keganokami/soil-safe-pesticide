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
  scripts: ["domain", "application", "infrastructure", "scripts"], // TODO(Phase 2): drop "scripts" once guard.mjs is gone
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
  application: /\bprocess\.|\bfetch\(|\bconsole\./,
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

function specifiers(src: string): string[] {
  const res = [
    /\bfrom\s*["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /^\s*import\s+["']([^"']+)["']/gm,
  ];
  return res.flatMap((re) => [...src.matchAll(re)].map((m) => m[1]));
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
      for (const spec of specifiers(src)) {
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
