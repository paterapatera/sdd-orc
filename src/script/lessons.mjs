import path from "node:path";
import { parseEnforcedByLines, validateEnforcedByTarget } from "./enforced-by.mjs";
import { diag, fencedLineMask, splitFrontmatter } from "./util.mjs";

export const LESSON_STATUSES = ["candidate", "trial", "effective", "ineffective", "rejected"];
export const LESSON_TARGETS = ["steering", "config-or-code", "sdd-orc-skill", "team-process"];
export const LESSON_SECTIONS = ["What happened", "Why", "Policy", "Occurrences", "Occurrence log", "Review closes", "Last reviewed", "Status", "Reason", "Target"];
const LAST_REVIEWED_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isValidCalendarDate(value) {
  if (!LAST_REVIEWED_DATE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
export const TRIAL_TO_EFFECTIVE_ISSUE_COUNT = 3;

const OCCURRENCE_LOG_LINE = /^-\s+(\d{4}-\d{2}-\d{2}):\s+(\S(?:.*\S)?)\s*$/;
const REVIEW_CLOSE_LINE = /^-\s+(\d{4}-\d{2}-\d{2})\s*$/;

const SLUG_RE = /^lessons\/(?!index\.md$)[a-z0-9]+(?:-[a-z0-9]+)*\.md$/;
const LESSONS_LINE = /^-\s+Lessons:\s*(.+)\s*$/;
const KEBAB_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function lessonInner(rel, docsDir) {
  if (!rel.startsWith(`${docsDir}/`)) return "";
  return rel.slice(docsDir.length + 1);
}

export function isLessonPageRel(docsDir, rel) {
  const inner = lessonInner(rel, docsDir);
  return SLUG_RE.test(inner);
}

export function isLessonsIndexRel(docsDir, rel) {
  return lessonInner(rel, docsDir) === "lessons/index.md";
}

function parseSections(body) {
  const sections = new Map();
  const lines = body.replace(/\r\n/g, "\n").replace(/\s+$/, "").split("\n");
  const fenceMask = fencedLineMask(lines);
  const h1 = lines.findIndex((line, i) => !fenceMask[i] && /^# /.test(line));
  let index = h1 >= 0 ? h1 + 1 : 0;
  while (index < lines.length) {
    if (fenceMask[index]) {
      index += 1;
      continue;
    }
    const match = /^## (.+)$/.exec(lines[index]);
    if (!match) {
      index += 1;
      continue;
    }
    const title = match[1].trim();
    const start = index + 1;
    index += 1;
    while (index < lines.length) {
      if (fenceMask[index]) {
        index += 1;
        continue;
      }
      if (/^## /.test(lines[index]) || /^# /.test(lines[index])) break;
      index += 1;
    }
    const content = lines.slice(start, index).join("\n").trim();
    sections.set(title, content);
  }
  return sections;
}

function lessonTitle(body) {
  const match = /^# (.+)$/m.exec(body);
  return match ? match[1].trim() : "";
}

function periodEndsSentence(text, index) {
  const ch = text[index];
  if (/[!?。．]/.test(ch)) return true;
  if (ch !== ".") return false;
  const before = text.slice(0, index);
  const after = text.slice(index + 1);
  if (/^\d/.test(after) && /(?:\d|v\d+)$/i.test(before)) return false;
  if (/^\d/.test(after) && /\bv\d+\.\d+$/i.test(before)) return false;
  if (/^g(?:\.|$)/i.test(after) && /\be$/i.test(before)) return false;
  if (/^e(?:\.|$)/i.test(after) && /\bi$/i.test(before)) return false;
  if (/\be\.g$/i.test(before)) return false;
  if (/\bi\.e$/i.test(before)) return false;
  if (/\betc$/i.test(before) && /^\./.test(after)) return false;
  return true;
}

export function firstSentence(text) {
  const trimmed = text.replace(/\s+/g, " ").trim();
  if (!trimmed) return "";
  for (let index = 0; index < trimmed.length; index += 1) {
    const ch = trimmed[index];
    if (!/[。．.!?]/.test(ch)) continue;
    if (!periodEndsSentence(trimmed, index)) continue;
    return trimmed.slice(0, index + 1).trim();
  }
  return trimmed.length > 120 ? trimmed.slice(0, 120).trim() : trimmed;
}

function parseLessonIndexEntry(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith("* [")) return null;
  let title = "";
  let index = 3;
  while (index < trimmed.length) {
    if (trimmed[index] === "\\" && trimmed[index + 1] === "]") {
      title += "]";
      index += 2;
      continue;
    }
    if (trimmed[index] === "]") break;
    title += trimmed[index];
    index += 1;
  }
  const rest = trimmed.slice(index);
  const slugMatch = /^\]\(\/lessons\/([a-z0-9]+(?:-[a-z0-9]+)*)\/\)/.exec(rest);
  if (!slugMatch) return null;
  return { title, slug: slugMatch[1] };
}

function lessonSlugs(map, docsDir) {
  return [...map.keys()]
    .filter((rel) => typeof map.get(rel) === "string" && isLessonPageRel(docsDir, rel))
    .map((rel) => path.posix.basename(rel, ".md"))
    .sort();
}

function countOccurrenceLogEntries(text) {
  let count = 0;
  for (const line of String(text || "").split("\n")) {
    if (OCCURRENCE_LOG_LINE.test(line.trim())) count += 1;
  }
  return count;
}

export function parseOccurrenceLogLines(text) {
  const entries = [];
  for (const line of String(text || "").split("\n")) {
    const match = OCCURRENCE_LOG_LINE.exec(line.trim());
    if (match) entries.push({ date: match[1], description: match[2] });
  }
  return entries;
}

function validateOccurrenceLogSection(rel, text, diags) {
  for (const line of String(text || "").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (!OCCURRENCE_LOG_LINE.test(trimmed)) {
      diags.push(diag(rel, 1, "LESSONS_OCCURRENCE_LOG", "Each Occurrence log line must be - YYYY-MM-DD: <description> (no issue or branch names)"));
      break;
    }
    const match = OCCURRENCE_LOG_LINE.exec(trimmed);
    if (match && !isValidCalendarDate(match[1])) {
      diags.push(diag(rel, 1, "LESSONS_OCCURRENCE_LOG", "Occurrence log dates must be valid YYYY-MM-DD calendar dates"));
      break;
    }
  }
}

function validateReviewClosesSection(rel, text, diags) {
  for (const line of String(text || "").split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (!REVIEW_CLOSE_LINE.test(trimmed)) {
      diags.push(diag(rel, 1, "LESSONS_REVIEW_CLOSES", "Each Review closes line must be - YYYY-MM-DD (close date when the lesson was reviewed without a new occurrence)"));
      break;
    }
    const match = REVIEW_CLOSE_LINE.exec(trimmed);
    if (match && !isValidCalendarDate(match[1])) {
      diags.push(diag(rel, 1, "LESSONS_REVIEW_CLOSES", "Review closes dates must be valid YYYY-MM-DD calendar dates"));
      break;
    }
  }
}

export function parseLastReviewedDate(text) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return "";
  return LAST_REVIEWED_DATE.test(trimmed) ? trimmed : null;
}

function validateLastReviewedSection(rel, text, diags) {
  const trimmed = String(text || "").trim();
  if (!trimmed) return;
  if (!LAST_REVIEWED_DATE.test(trimmed) || !isValidCalendarDate(trimmed)) {
    diags.push(diag(rel, 1, "LESSONS_LAST_REVIEWED", "Last reviewed must be empty or a single YYYY-MM-DD date"));
  }
}

function parseLessonsDisposition(line) {
  const match = LESSONS_LINE.exec(line.trim());
  if (!match) return null;
  const value = match[1].trim();
  if (value.startsWith("excluded:")) {
    const reason = value.slice("excluded:".length).trim();
    if (!reason) return { type: "invalid", value };
    return { type: "excluded", value: reason };
  }
  if (KEBAB_SLUG.test(value)) return { type: "slug", value };
  return { type: "invalid", value };
}

export function parseFeedbackEntries(feedbackText) {
  if (!feedbackText.trim()) return [];
  const entries = [];
  const lines = feedbackText.replace(/\r\n/g, "\n").split("\n");
  const fenceMask = fencedLineMask(lines);
  let index = 0;
  while (index < lines.length) {
    if (fenceMask[index]) {
      index += 1;
      continue;
    }
    const match = /^## (.+)$/.exec(lines[index]);
    if (!match) {
      index += 1;
      continue;
    }
    const heading = match[1].trim();
    const line = index + 1;
    const start = index + 1;
    index += 1;
    while (index < lines.length) {
      if (fenceMask[index]) {
        index += 1;
        continue;
      }
      if (/^## /.test(lines[index])) break;
      index += 1;
    }
    entries.push({ heading, line, lines: lines.slice(start, index) });
  }
  return entries;
}

function feedbackDisposition(entry) {
  for (const line of entry.lines) {
    const parsed = parseLessonsDisposition(line);
    if (parsed) return parsed;
  }
  return null;
}

export function parseFixItems(feedbackText) {
  const fixes = [];
  if (!feedbackText?.trim()) return fixes;
  for (const entry of parseFeedbackEntries(feedbackText)) {
    for (let index = 0; index < entry.lines.length; index += 1) {
      const line = entry.lines[index];
      if (!/^-\s+Fix:\s*/.test(line)) continue;
      const baseIndent = line.match(/^(\s*)/)[1].length;
      if (baseIndent !== 0) continue;
      const block = [line];
      for (let j = index + 1; j < entry.lines.length; j += 1) {
        const next = entry.lines[j];
        if (!next.trim()) {
          block.push(next);
          continue;
        }
        const nextIndent = next.match(/^(\s*)/)[1].length;
        if (nextIndent <= baseIndent && /^\s*-\s+Fix:\s*/.test(next)) break;
        if (nextIndent <= baseIndent && /^\s*-\s+/.test(next) && !/^\s*-\s+Lessons:/.test(next)) break;
        block.push(next);
      }
      fixes.push({ line: entry.line + index + 1, lines: block });
    }
  }
  return fixes;
}

function fixDisposition(fix) {
  for (const line of fix.lines) {
    const parsed = parseLessonsDisposition(line);
    if (parsed) return parsed;
  }
  return null;
}

export function validateCloseLessons(config, issue, files, map, diags, docsDir) {
  const feedbackPath = `${config.docsDir}/issues/${issue}/feedback.md`;
  const feedbackText = files.feedback || "";
  const entries = parseFeedbackEntries(feedbackText);
  for (const entry of entries) {
    const disposition = feedbackDisposition(entry);
    if (!disposition) {
      diags.push(diag(feedbackPath, entry.line, "LESSONS_UNPROCESSED", `Add - Lessons: <slug> or - Lessons: excluded: <reason> after approval for "${entry.heading}"`));
      continue;
    }
    if (disposition.type === "invalid") {
      diags.push(diag(feedbackPath, entry.line, "LESSONS_UNPROCESSED", `Invalid Lessons line for "${entry.heading}"`));
      continue;
    }
    if (disposition.type === "slug") {
      const rel = `${docsDir}/lessons/${disposition.value}.md`;
      if (!map.has(rel)) {
        diags.push(diag(feedbackPath, entry.line, "LESSONS_UNPROCESSED", `Lessons slug ${disposition.value} has no page at knowledge/lessons/${disposition.value}.md`));
      }
    }
  }
  const fixes = parseFixItems(files.feedback || "");
  for (const fix of fixes) {
    const disposition = fixDisposition(fix);
    if (!disposition) {
      diags.push(diag(feedbackPath, fix.line, "LESSONS_UNPROCESSED", "Each top-level Fix: entry needs - Lessons: <slug> or - Lessons: excluded: <reason> after confirmation"));
      continue;
    }
    if (disposition.type === "slug") {
      const rel = `${docsDir}/lessons/${disposition.value}.md`;
      if (!map.has(rel)) {
        diags.push(diag(feedbackPath, fix.line, "LESSONS_UNPROCESSED", `Lessons slug ${disposition.value} has no page at knowledge/lessons/${disposition.value}.md`));
      }
    }
  }
}

export function regenerateLessonsIndex(map, docsDir) {
  const indexRel = `${docsDir}/lessons/index.md`;
  const header = `# Lessons

What went wrong in past work and which policy prevents a repeat.
`;
  const entries = [];
  for (const slug of lessonSlugs(map, docsDir)) {
    const rel = `${docsDir}/lessons/${slug}.md`;
    const body = splitFrontmatter(String(map.get(rel))).body;
    const sections = parseSections(body);
    const title = lessonTitle(body) || slug;
    const problem = firstSentence(sections.get("What happened") || "");
    const why = firstSentence(sections.get("Why") || "");
    const policy = firstSentence(sections.get("Policy") || "");
    const summary = [problem, why, policy].filter(Boolean).join(" ");
    entries.push(`* [${title.replace(/]/g, "\\]")}](/lessons/${slug}/) - ${summary || title}`);
  }
  const lines = header.trimEnd().split("\n");
  if (entries.length) {
    lines.push("");
    lines.push(...entries);
  }
  lines.push("");
  map.set(indexRel, `${lines.join("\n")}`);
}

export function validateLessons(map, docsDir, diags, options = {}) {
  const root = options.root || "";
  const indexRel = `${docsDir}/lessons/index.md`;
  const slugs = lessonSlugs(map, docsDir);
  const hasLessons = slugs.length > 0 || map.has(indexRel);
  if (!hasLessons) return;

  if (!map.has(indexRel)) {
    diags.push(diag(indexRel, 1, "LESSONS_INDEX", "lessons/index.md is required when lesson pages exist"));
    return;
  }

  const indexedSlugs = new Set();
  for (const line of String(map.get(indexRel)).split("\n")) {
    const match = parseLessonIndexEntry(line);
    if (!match) continue;
    indexedSlugs.add(match.slug);
  }

  for (const slug of slugs) {
    if (!indexedSlugs.has(slug)) {
      diags.push(diag(indexRel, 1, "LESSONS_INDEX", `Index is missing entry for lesson ${slug}`));
    }
  }
  for (const slug of indexedSlugs) {
    if (!slugs.includes(slug)) {
      diags.push(diag(indexRel, 1, "LESSONS_INDEX", `Index links to missing lesson page ${slug}.md`));
    }
  }

  for (const slug of slugs) {
    const rel = `${docsDir}/lessons/${slug}.md`;
    const raw = String(map.get(rel));
    const body = splitFrontmatter(raw).body;
    if (!/^# .+/m.test(body)) diags.push(diag(rel, 1, "LESSONS_PAGE", "Lesson page needs an H1 title"));
    const sections = parseSections(body);
    for (const name of LESSON_SECTIONS) {
      if (name === "Last reviewed") {
        if (sections.has(name)) validateLastReviewedSection(rel, sections.get(name), diags);
        continue;
      }
      if (!sections.has(name)) diags.push(diag(rel, 1, "LESSONS_PAGE", `Missing section ## ${name}`));
    }
    const status = (sections.get("Status") || "").trim().toLowerCase();
    const reason = (sections.get("Reason") || "").trim();
    if (!LESSON_STATUSES.includes(status)) {
      diags.push(diag(rel, 1, "LESSONS_STATUS", `Status must be one of ${LESSON_STATUSES.join(", ")}`));
    }
    const target = (sections.get("Target") || "").trim();
    if (!LESSON_TARGETS.includes(target)) {
      diags.push(diag(rel, 1, "LESSONS_TARGET", `Target must be one of ${LESSON_TARGETS.join(", ")}`));
    }
    const negative = ["ineffective", "rejected"].includes(status);
    if (negative && !reason) {
      diags.push(diag(rel, 1, "LESSONS_REASON", "Reason is required when status is ineffective or rejected"));
    }
    if (!negative && reason) {
      diags.push(diag(rel, 1, "LESSONS_REASON", "Reason must be empty unless status is ineffective or rejected"));
    }
    const occ = (sections.get("Occurrences") || "").trim();
    const logText = sections.get("Occurrence log") || "";
    const logCount = countOccurrenceLogEntries(logText);
    validateOccurrenceLogSection(rel, logText, diags);
    validateReviewClosesSection(rel, sections.get("Review closes") || "", diags);
    if (!/^\d+$/.test(occ) || Number(occ) < 1) {
      diags.push(diag(rel, 1, "LESSONS_OCCURRENCES", "Occurrences must be a positive integer"));
    } else if (logCount > 0 && Number(occ) < logCount) {
      diags.push(diag(rel, 1, "LESSONS_OCCURRENCES", `Occurrences must be at least the number of Occurrence log entries (${logCount})`));
    }
    const trialOrAbove = ["trial", "effective"].includes(status);
    const enforcedTargets = parseEnforcedByLines(raw);
    if (target === "config-or-code" && trialOrAbove) {
      if (!enforcedTargets.length) {
        diags.push(diag(rel, 1, "KNOWLEDGE_ENFORCED", "Lessons with Target config-or-code and Status trial or effective need at least one - Enforced-by: line"));
      }
    }
    if (root) {
      const bodyLines = raw.split("\n");
      for (let lineIndex = 0; lineIndex < bodyLines.length; lineIndex += 1) {
        const match = /^-\s+Enforced-by:\s*(.+)\s*$/.exec(bodyLines[lineIndex]);
        if (!match) continue;
        validateEnforcedByTarget(root, rel, lineIndex + 1, match[1], diags);
      }
    }
  }
}

export const FEEDBACK_HEADING = `# Feedback

Append-only log for this issue. Add one \`##\` entry per event (short, plain language).

Entry heading format: \`## YYYY-MM-DD <skill> — <kind>\`

After the person confirms lesson records at close, add \`- Lessons: <kebab-slug>\` or \`- Lessons: excluded: <reason>\` to each feedback entry, including entries whose \`- Fix:\` line records a review fix (one disposition per top-level \`- Fix:\` entry).
`;
