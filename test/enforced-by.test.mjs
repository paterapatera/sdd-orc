import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { validateEnforcedByTarget } from "../src/script/enforced-by.mjs";

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "sdd-enforced-"));
}

function collect(root, rel, line, target) {
  const diags = [];
  validateEnforcedByTarget(root, rel, line, target, diags);
  return diags;
}

test("Enforced-by rejects empty value", () => {
  const root = tempDir();
  const diags = collect(root, "docs/knowledge/decision/x.md", 2, "   ");
  assert.equal(diags.length, 1);
  assert.match(diags[0].message, /empty/);
  assert.equal(diags[0].rule, "KNOWLEDGE_ENFORCED");
});

test("Enforced-by rejects absolute paths", () => {
  const root = tempDir();
  const diags = collect(root, "docs/knowledge/decision/x.md", 2, "/etc/passwd");
  assert.match(diags[0].message, /repository-relative/);
});

test("Enforced-by rejects missing file path", () => {
  const root = tempDir();
  const diags = collect(root, "docs/knowledge/decision/x.md", 2, "scripts/no-such-file.mjs");
  assert.match(diags[0].message, /does not exist/);
});

test("Enforced-by accepts existing relative file", () => {
  const root = tempDir();
  fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
  fs.writeFileSync(path.join(root, "scripts/check.mjs"), "// ok\n");
  const diags = collect(root, "docs/knowledge/decision/x.md", 2, "scripts/check.mjs");
  assert.equal(diags.length, 0);
});

test("Enforced-by rejects missing npm run script when package.json exists", () => {
  const root = tempDir();
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ scripts: { test: "node -e \"\"" } }));
  const diags = collect(root, "docs/knowledge/lessons/x.md", 4, "npm run nonexistent");
  assert.match(diags[0].message, /missing from package\.json/);
  assert.match(diags[0].message, /nonexistent/);
});

test("Enforced-by accepts npm run script that exists", () => {
  const root = tempDir();
  fs.writeFileSync(path.join(root, "package.json"), JSON.stringify({ scripts: { lint: "node -e \"\"" } }));
  const diags = collect(root, "docs/knowledge/lessons/x.md", 4, "npm run lint");
  assert.equal(diags.length, 0);
});

test("Enforced-by accepts node commands without package.json scripts", () => {
  const root = tempDir();
  const diags = collect(root, "docs/knowledge/lessons/x.md", 4, "node scripts/foo.mjs");
  assert.equal(diags.length, 0);
});