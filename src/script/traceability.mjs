import { escapeRegExp } from "./util.mjs";

const DEFAULT_DEF_PATTERNS = [
  /^\s*(?:it|test|describe|context)\s*\(/,
  /^\s*def\s+test_/,
  /^\s*func\s+Test[A-Za-z0-9_]*\s*\(/,
];

const DEFAULT_ASSERTION_WORDS = [
  "expect",
  "assert",
  "should",
  "must",
  "t.Fatal",
  "t.Error",
  "fail(",
  "assert_eq",
  "assertEqual",
];

function configDefPatterns(config) {
  const raw = config?.traceabilityPattern;
  if (!Array.isArray(raw) || !raw.length) return DEFAULT_DEF_PATTERNS;
  const patterns = [];
  for (const entry of raw) {
    if (typeof entry !== "string" || !entry.trim()) continue;
    try {
      patterns.push(new RegExp(entry));
    } catch {
      continue;
    }
  }
  return patterns.length ? patterns : DEFAULT_DEF_PATTERNS;
}

function assertionWords(config) {
  const raw = config?.traceabilityAssertionPattern;
  if (Array.isArray(raw) && raw.length) {
    return raw.filter((item) => typeof item === "string" && item.trim());
  }
  return DEFAULT_ASSERTION_WORDS;
}

function isCommentLine(trimmed) {
  return trimmed.startsWith("//") || trimmed.startsWith("#") || trimmed.startsWith("*");
}

function isTestDefinitionLine(line, defPatterns) {
  const trimmed = line.trim();
  if (!trimmed || isCommentLine(trimmed)) return false;
  return defPatterns.some((pattern) => pattern.test(line));
}

function assertionInText(text, words) {
  const lower = text.toLowerCase();
  return words.some((word) => lower.includes(word.toLowerCase()));
}

function blockUntilNextDef(lines, startIndex, defPatterns) {
  const block = [];
  for (let index = startIndex; index < lines.length; index += 1) {
    const line = lines[index];
    if (index > startIndex && isTestDefinitionLine(line, defPatterns)) break;
    block.push(line);
  }
  return block;
}

export function analyzeTestFileText(text, config = {}) {
  const defPatterns = configDefPatterns(config);
  const words = assertionWords(config);
  const lines = text.split("\n");
  const definitions = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!isTestDefinitionLine(line, defPatterns)) continue;
    const block = blockUntilNextDef(lines, index, defPatterns);
    definitions.push({ line: index + 1, lineText: line, blockText: block.join("\n") });
  }
  return { definitions, defPatterns, assertionWords: words };
}

export function idOnDefinitionLines(text, id, config = {}) {
  const { definitions } = analyzeTestFileText(text, config);
  const pattern = new RegExp(`\\b${escapeRegExp(id)}\\b`);
  const hits = [];
  for (const def of definitions) {
    if (pattern.test(def.lineText)) hits.push(def.line);
  }
  return hits;
}

export function idOnlyInComments(text, id, config = {}) {
  const pattern = new RegExp(`\\b${escapeRegExp(id)}\\b`);
  if (!pattern.test(text)) return false;
  return idOnDefinitionLines(text, id, config).length === 0;
}

export function emptyTestsForId(text, id, config = {}) {
  const { definitions, assertionWords: words } = analyzeTestFileText(text, config);
  const pattern = new RegExp(`\\b${escapeRegExp(id)}\\b`);
  const empty = [];
  for (const def of definitions) {
    if (!pattern.test(def.lineText)) continue;
    if (!assertionInText(def.blockText, words)) empty.push(def.line);
  }
  return empty;
}

export function collectScenarioIds(text) {
  const ids = new Set();
  const re = /\b(REQ(?:-[A-Z0-9]+)+#S\d+)\b/g;
  let match;
  while ((match = re.exec(text)) !== null) ids.add(match[1]);
  return [...ids];
}

export function traceabilityTestCorpus(fileTexts) {
  return [...fileTexts.values()].join("\n");
}

export function scenarioIdsFromIssueTexts(...texts) {
  const ids = new Set();
  for (const text of texts) {
    if (!text) continue;
    for (const id of collectScenarioIds(text)) ids.add(id);
  }
  return [...ids];
}