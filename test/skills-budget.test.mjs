import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const skillsRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../templates/skills");

const LIMITS = {
  "sdd-lessons/SKILL.md": { lines: 130, words: 1700 },
  "sdd-req/SKILL.md": { lines: 85, words: 1665 },
  "sdd-close/SKILL.md": { lines: 70, words: 1700 },
  "sdd-design/SKILL.md": { lines: 58, words: 1120 },
  "sdd-init/SKILL.md": { lines: 62, words: 650 },
  "sdd-proto/SKILL.md": { lines: 58, words: 600 },
};

test("skill documents stay within word and line budgets", () => {
  for (const [rel, limit] of Object.entries(LIMITS)) {
    const text = fs.readFileSync(path.join(skillsRoot, rel), "utf8");
    const lines = text.split("\n").length;
    const words = text.split(/\s+/).filter(Boolean).length;
    assert.ok(lines <= limit.lines, `${rel} has ${lines} lines (max ${limit.lines})`);
    assert.ok(words <= limit.words, `${rel} has ${words} words (max ${limit.words})`);
  }
});