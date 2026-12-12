import assert from "node:assert/strict";
import { test } from "node:test";
import { fencedLineMask, parseYamlScalar } from "../src/script/util.mjs";
import { parseVerificationMarkdown, validateVerificationMarkdown } from "../src/script/verification.mjs";
import { validateIssueName } from "../src/script/engine.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("fencedLineMask tracks fence character length and rejects invalid backtick info strings", () => {
  const lines = [
    "```code``` still prose",
    "not fenced",
    "~~~",
    "tilde block",
    "~~~",
    "```",
    "bad open",
  ];
  const mask = fencedLineMask(lines);
  assert.equal(mask[0], false);
  assert.equal(mask[1], false);
  assert.equal(mask[2], true);
  assert.equal(mask[3], true);
  assert.equal(mask[4], true);
  assert.equal(mask[5], true);
  assert.equal(mask[6], true);
});

test("fencedLineMask opens tilde fences with an info string", () => {
  const lines = ["~~~js", "# not a real heading", "still inside", "~~~"];
  const mask = fencedLineMask(lines);
  assert.deepEqual(mask, [true, true, true, true]);
});

test("fencedLineMask closes only on matching fence char and length", () => {
  const lines = ["````", "four ticks inside", "```", "still inside", "````"];
  const mask = fencedLineMask(lines);
  assert.deepEqual(mask, [true, true, true, true, true]);
});

test("parseYamlScalar round-trips JSON-escaped double-quoted scalars", () => {
  const value = parseYamlScalar(JSON.stringify('say "hi" \\ path'));
  assert.equal(value, 'say "hi" \\ path');
});

test("verification parser allows a..b filenames and star bullets", () => {
  const text = `# Mechanical verification

## Commands

* npm test

## Locked files

- test/a..b.test.js
`;
  const parsed = parseVerificationMarkdown(text);
  assert.deepEqual(parsed.commands, ["npm test"]);
  assert.deepEqual(parsed.files, ["test/a..b.test.js"]);
});

test("validateIssueName rejects traversal and regexp metacharacters", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sdd-issue-"));
  const config = { docsDir: "docs" };
  fs.mkdirSync(path.join(root, "docs", "issues"), { recursive: true });
  assert.ok(validateIssueName(root, config, "../escape"));
  assert.ok(validateIssueName(root, config, "fix(a"));
  assert.equal(validateIssueName(root, config, "invoice-reissue"), null);
});

test("manual-only verification passes shape validation", () => {
  const text = `# Mechanical verification

## Commands

## Locked files

## Manual verification

- [ ] Confirm on screen
`;
  const diags = [];
  const parsed = validateVerificationMarkdown(text, "verification.md", diags);
  assert.ok(parsed);
  assert.equal(diags.length, 0);
});