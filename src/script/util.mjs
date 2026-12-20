import { createHash } from "node:crypto";

export const FORMAT_VERSION = 1;

export const MANAGED_TYPES = {
  "spec.md": "Specification",
  "interfaces.md": "Interface Specification",
  "data.md": "Data Specification",
  "quality.md": "Quality Requirements",
};

export const STEERING_H2 = {
  "product.md": ["Purpose", "Stakeholders and Users", "Capabilities Overview", "External Systems", "Operational Scenarios", "Constraints", "Related"],
  "architecture.md": ["Overview", "Quality Priorities", "Context View", "Component View", "Runtime View", "Deployment View", "Cross-cutting Concerns", "Related"],
  "tech.md": ["Stack", "Development Environment", "Common Commands", "Coding Conventions", "Testing Approach", "Related"],
  "structure.md": ["Repository Layout", "Module Boundaries", "Naming Conventions", "Dependency Rules", "Code-to-Specs Mapping", "Related"],
  "glossary.md": ["Terms", "Related"],
};

export const REQUIRED_STEERING = ["product.md", "glossary.md", "architecture.md", "tech.md", "structure.md"];

export const KINDS = ["REST API", "Event", "File", "UI", "CLI", "Library", "Batch"];
export const DIRECTIONS = ["Provided", "Consumed"];
export const CLASSIFICATIONS = ["Public", "Internal", "Confidential", "Personal"];
export const CHARACTERISTICS = ["Functional suitability", "Performance efficiency", "Compatibility", "Interaction capability", "Reliability", "Security", "Maintainability", "Flexibility", "Safety"];
export const VERIFICATIONS = ["Test", "Analysis", "Inspection", "Demonstration"];
export const TEST_LEVELS = ["Unit", "Integration", "Contract", "E2E", "Performance", "Security", "Manual"];
export const LOG_ACTIONS = ["Added", "Modified", "Removed", "Moved", "Split", "Merged", "Retired", "Superseded", "Deprecated", "Amended", "Resync"];
export const ADR_H2 = ["Status", "Context and Problem Statement", "Decision Drivers", "Considered Options", "Decision Outcome", "Pros and Cons of the Options", "Related"];
export const SPEC_H2 = ["Purpose", "Scope", "Definitions", "Identifier", "Requirements", "Constraints and Assumptions", "Related"];
export const LOCKED_SECTIONS = new Set(["Identifier", "Status"]);

export const EARS = {
  en: { given: "**Given**", when: "**When**", then: "**Then**", suite: "full existing test suite" },
  ja: { given: "**前提**", when: "**もし**", then: "**ならば**", suite: "既存のテストをすべて実行" },
};

export function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function normalizeForHash(text) {
  let value = String(text).replace(/\r\n/g, "\n").trim();
  const levels = [...value.matchAll(/^(#{1,6}) /gm)].map((match) => match[1].length);
  const min = levels.length ? Math.min(...levels) : 1;
  value = value.replace(/^(#{1,6}) /gm, (_, marks) => `${"#".repeat(marks.length - min + 1)} `);
  return value;
}

export function sameAfterApply(current, next) {
  const left = normalizeForHash(current);
  const right = normalizeForHash(next);
  if (left === right) return true;
  if (!/-NEW-\d+\b/.test(right)) return false;
  const pattern = right
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\b((?:REQ|IF|DATA|NFR)-[A-Z]{2,6}|ADR)-NEW-\d+\b/g, "$1-\\d+");
  return new RegExp(`^${pattern}$`).test(left);
}

export function baseHash(text) {
  return createHash("sha256").update(normalizeForHash(text)).digest("hex").slice(0, 12);
}

export function diag(file, line, rule, message, extra = {}) {
  return { path: file, line, rule, message, ...extra };
}

export function formatDiagnostics(items) {
  return items.map((item) => {
    const prefix = item.note ? "note: " : "";
    return `${item.path}:${item.line}: ${prefix}${item.rule} ${item.message}`;
  }).join("\n");
}

export function splitFrontmatter(text) {
  const source = String(text).replace(/\r\n/g, "\n");
  if (!source.startsWith("---\n")) return { data: {}, body: source, preface: 0 };
  const end = source.indexOf("\n---", 4);
  if (end < 0) return { data: {}, body: source, preface: 0 };
  const raw = source.slice(4, end);
  let rest = source.slice(end + 4);
  if (rest.startsWith("\n")) rest = rest.slice(1);
  return { data: parseYamlBlock(raw), body: rest, preface: raw.split("\n").length + 2 };
}

export function parseYamlBlock(raw) {
  const data = {};
  for (const line of raw.split("\n")) {
    const match = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (!match) continue;
    data[match[1]] = parseYamlScalar(match[2]);
  }
  return data;
}

export function parseYamlScalar(raw) {
  const value = raw.trim();
  if (value.startsWith("[") && value.endsWith("]")) {
    const inner = value.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(",").map((part) => part.trim().replace(/^["']|["']$/g, ""));
  }
  if (value.startsWith('"') && value.endsWith('"')) {
    try {
      return JSON.parse(value);
    } catch {
      return value.slice(1, -1);
    }
  }
  return value.replace(/^['"]|['"]$/g, "");
}

export function escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const DEFAULT_COMMAND_TIMEOUT_MS = 300_000;

export function commandTimeoutMs(config) {
  const value = config?.commandTimeoutMs;
  if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
  return DEFAULT_COMMAND_TIMEOUT_MS;
}

export function quoteYaml(value) {
  return JSON.stringify(String(value));
}

export function renderFrontmatter(data, keys) {
  const lines = ["---"];
  for (const key of keys) {
    if (data[key] == null) continue;
    if (Array.isArray(data[key])) lines.push(`${key}: [${data[key].join(", ")}]`);
    else lines.push(`${key}: ${quoteYaml(data[key])}`);
  }
  lines.push("---", "");
  return lines.join("\n");
}

export function joinDoc(data, body, keys = ["type", "title", "description", "tags"]) {
  const text = body.endsWith("\n") ? body : `${body}\n`;
  return `${renderFrontmatter(data, keys)}${text.startsWith("\n") ? text.slice(1) : text}`;
}

export function kebab(text) {
  return String(text)
    .normalize("NFKD")
    .replace(/['’]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

export function isKebabTag(value) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

export function lineNumberAt(text, index) {
  return text.slice(0, index).split("\n").length;
}

export function shiftHeadings(text, delta) {
  return text.replace(/^(#{1,6}) /gm, (_, marks) => {
    const next = Math.min(6, Math.max(1, marks.length + delta));
    return `${"#".repeat(next)} `;
  });
}

export function stripCodeFences(text) {
  return text.replace(/```[\s\S]*?```/g, "");
}

/** Per-line mask: true when the line is inside a fenced ``` or ~~~ block. */
export function fencedLineMask(lines) {
  const inside = new Array(lines.length).fill(false);
  let inFence = false;
  let fenceChar = "";
  let fenceLen = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const trimmed = lines[index].trim();
    if (inFence) {
      inside[index] = true;
      const closeMatch = fenceChar === "`" ? /^(`{3,})(?:\s*)$/.exec(trimmed) : /^(~{3,})(?:\s*)$/.exec(trimmed);
      if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
        inFence = false;
        fenceChar = "";
        fenceLen = 0;
      }
      continue;
    }
    const tildeOpen = /^(~{3,})(.*)$/.exec(trimmed);
    if (tildeOpen) {
      fenceChar = "~";
      fenceLen = tildeOpen[1].length;
      inFence = true;
      inside[index] = true;
      continue;
    }
    const backtickOpen = /^(`{3,})(.*)$/.exec(trimmed);
    if (backtickOpen) {
      const info = backtickOpen[2] || "";
      if (info.includes("`")) continue;
      fenceChar = "`";
      fenceLen = backtickOpen[1].length;
      inFence = true;
      inside[index] = true;
    }
  }
  return inside;
}

export function proposalQuick(proposal) {
  const caps = /^-\s+Capabilities:\s*(.+)$/m.exec(proposal)?.[1]?.trim();
  const steering = /^-\s+Steering:\s*(.+)$/m.exec(proposal)?.[1]?.trim();
  const decisions = /^-\s+Decisions:\s*(.+)$/m.exec(proposal)?.[1]?.trim();
  return caps === "none" && steering === "none" && decisions === "none";
}

function statusValueIsApproved(value) {
  const trimmed = String(value).trim();
  if (!trimmed) return false;
  return /^approved(?=$|[\s,:;(]|[\u2014\u2013])/i.test(trimmed);
}

export function proposalCustomerPrototype(proposal) {
  const source = proposal.replace(/\r\n?/g, "\n");
  const line = source.split("\n").find((row) => /customer\s+prototype/i.test(row));
  if (!line) return "skip";
  const normalized = line.replace(/^\s*[-*+]\s+/, "").replace(/\*\*/g, "").replace(/`/g, "").trim();
  const match = /customer\s+prototype\s*:\s*.*?\b(needed|skip)\b/i.exec(normalized);
  return match ? match[1].toLowerCase() : "skip";
}

export function intentApproved(intentText) {
  if (!intentText) return false;
  const text = intentText.replace(/\r\n?/g, "\n");
  const heading = /^##[ \t]+Status(?::[ \t]*([^\n]*))?[ \t]*$/im.exec(text);
  if (!heading) return false;
  const inlineValue = heading[1];
  if (inlineValue !== undefined && inlineValue.trim() !== "") {
    return statusValueIsApproved(inlineValue);
  }
  const afterHeading = text.slice(heading.index + heading[0].length);
  const bodyMatch = /^\n([\s\S]*?)(?=\n##[ \t]+|\n#[ \t]+|$)/.exec(afterHeading);
  const body = bodyMatch ? bodyMatch[1] : "";
  const firstLine = body.split("\n").map((row) => row.trim()).find((row) => row.length > 0);
  if (!firstLine) return false;
  return statusValueIsApproved(firstLine);
}

export function isQuickIssue(files) {
  return !files.requirements && !files.design && Boolean(files.proposal) && proposalQuick(files.proposal);
}

export const SPAWN_MAX_BUFFER = 50 * 1024 * 1024;
const DIAG_DETAIL_MAX_CHARS = 32 * 1024;

export function truncateDiagDetail(text) {
  const raw = String(text || "");
  if (raw.length <= DIAG_DETAIL_MAX_CHARS) return raw;
  const note = `…(output truncated, showing last ${DIAG_DETAIL_MAX_CHARS} characters)\n`;
  return note + raw.slice(-DIAG_DETAIL_MAX_CHARS);
}

export function spawnResultFailureMessage(result, label) {
  if (result.error) return `${label}: ${result.error.code || "error"} ${result.error.message}`;
  if (result.signal) return `${label}: terminated by signal ${result.signal}`;
  if ((result.status ?? 1) !== 0) return `${label}: exit ${result.status ?? 1}`;
  return "";
}

const META_KEYS = new Set(["base", "change", "reason", "after", "rationale", "title", "description", "tags", "code", "compatibility", "slug"]);

export function parseMeta(block) {
  const lines = block.replace(/\r\n/g, "\n").split("\n");
  const meta = {};
  let index = 0;
  while (index < lines.length && lines[index].trim() === "") index += 1;
  while (index < lines.length) {
    const match = /^-\s+([A-Za-z][A-Za-z0-9 ]*):\s*(.*)$/.exec(lines[index]);
    if (!match || !META_KEYS.has(match[1].trim().toLowerCase())) break;
    meta[match[1].trim().toLowerCase()] = match[2].trim();
    index += 1;
  }
  return { meta, content: lines.slice(index).join("\n").trim() };
}

export function parseListValue(value) {
  const text = String(value ?? "").trim();
  if (text.startsWith("[") && text.endsWith("]")) {
    const inner = text.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(",").map((part) => part.trim());
  }
  return text ? [text] : [];
}

export function termKey(text) {
  return [...text].map((char) => char.toLowerCase().codePointAt(0));
}

export function compareTerms(left, right) {
  const a = termKey(left);
  const b = termKey(right);
  const count = Math.min(a.length, b.length);
  for (let index = 0; index < count; index += 1) {
    if (a[index] !== b[index]) return a[index] - b[index];
  }
  return a.length - b.length;
}

export const ID_RE = /\b(REQ|IF|DATA|NFR)-([A-Z]{2,6})-(\d+)\b/g;
export const PROVISIONAL_RE = /\b((?:REQ|IF|DATA|NFR)-[A-Z]{2,6}-NEW-\d+|ADR-NEW-\d+)\b/g;

export function freshIdPattern(prefix, cap) {
  return new RegExp(`\\b${prefix}-${cap}-(\\d+)\\b`, "g");
}
