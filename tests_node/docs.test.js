// The repo's own docs: the README, docs/dev-guide.md and docs/decisions/.
// These checks keep them usable and safe to publish: links point at files
// that exist, every `mise run` task they name is real, and nothing private
// (an AWS account ID or key, a phone number) slips in.

import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DECISIONS = join(ROOT, "docs/decisions");
const MIN_DECISIONS = 8;

const docFiles = () => [
  join(ROOT, "README.md"),
  join(ROOT, "docs/dev-guide.md"),
  ...readdirSync(DECISIONS)
    .filter((name) => name.endsWith(".md"))
    .map((name) => join(DECISIONS, name)),
];

test("the README, dev guide and decisions exist", () => {
  assert.ok(existsSync(join(ROOT, "docs/dev-guide.md")), "docs/dev-guide.md");
  assert.ok(existsSync(DECISIONS), "docs/decisions/");
  const decisions = readdirSync(DECISIONS).filter((n) => /^\d{3}-.+\.md$/.test(n));
  assert.ok(decisions.length >= MIN_DECISIONS, `only ${decisions.length} decisions`);
});

test("relative links in the docs point at files that exist", () => {
  const link = /\]\(([^)\s]+)\)/g;
  for (const file of docFiles()) {
    for (const [, target] of readFileSync(file, "utf8").matchAll(link)) {
      if (/^(https?:|mailto:|#)/.test(target)) continue;
      const path = join(dirname(file), target.split("#")[0]);
      assert.ok(existsSync(path), `${file}: ${target}`);
    }
  }
});

test("every `mise run` task the docs name exists", () => {
  const tasks = new Set(
    [...readFileSync(join(ROOT, "mise.toml"), "utf8").matchAll(/^\[tasks\.([\w-]+)\]/gm)].map((m) => m[1]),
  );
  for (const file of docFiles()) {
    for (const [, name] of readFileSync(file, "utf8").matchAll(/(?:^\s*|`)mise run ([\w-]+)/gm)) {
      assert.ok(tasks.has(name), `${file}: mise run ${name}`);
    }
  }
});

test("the docs and .env.example hold nothing private", () => {
  const phone = /\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/;
  for (const file of [...docFiles(), join(ROOT, ".env.example")]) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /\b\d{12}\b/, `${file}: looks like an AWS account ID`);
    assert.doesNotMatch(text, /\b(AKIA|ASIA)[A-Z0-9]{16}\b/, `${file}: looks like an AWS access key`);
    assert.doesNotMatch(text, phone, `${file}: looks like a phone number`);
  }
});
