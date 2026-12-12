import { diag } from "./util.mjs";

const DEFAULT_FORBIDDEN = [
  ".skip(",
  ".only(",
  "xit(",
  "xdescribe(",
  "@ts-ignore",
  "@ts-expect-error",
  "eslint-disable",
  "|| true",
  "|| exit 0",
];

function parseForbiddenEntry(entry) {
  if (typeof entry === "string") {
    if (entry.startsWith("/") && entry.lastIndexOf("/") > 0) {
      const last = entry.lastIndexOf("/");
      const body = entry.slice(1, last);
      const flags = entry.slice(last + 1);
      return { type: "regex", source: body, flags, label: entry };
    }
    return { type: "substring", value: entry, label: entry };
  }
  if (entry && typeof entry === "object" && typeof entry.pattern === "string") {
    const pattern = entry.pattern;
    if (pattern.startsWith("/") && pattern.lastIndexOf("/") > 0) {
      const last = pattern.lastIndexOf("/");
      const body = pattern.slice(1, last);
      const flags = pattern.slice(last + 1);
      return { type: "regex", source: body, flags, label: pattern };
    }
    return { type: "substring", value: pattern, label: pattern };
  }
  return null;
}

function matchForbidden(text, rule) {
  if (!rule) return false;
  if (rule.type === "substring") return text.includes(rule.value);
  try {
    return new RegExp(rule.source, rule.flags).test(text);
  } catch {
    return false;
  }
}

function allowsLine(rel, lineText, allowList) {
  for (const item of allowList) {
    if (!item || typeof item !== "object") continue;
    if (item.file && item.file !== rel) continue;
    const rule = parseForbiddenEntry(item.pattern || item);
    if (!rule) continue;
    if (!matchForbidden(lineText, rule)) continue;
    if (!item.reason || typeof item.reason !== "string" || !item.reason.trim()) continue;
    return true;
  }
  return false;
}

export function normalizedStaticRules(config) {
  const raw = config?.staticRules;
  if (!raw || typeof raw !== "object") return null;
  const forbiddenInput = Array.isArray(raw.forbidden) && raw.forbidden.length ? raw.forbidden : DEFAULT_FORBIDDEN;
  const forbidden = forbiddenInput.map(parseForbiddenEntry).filter(Boolean);
  if (!forbidden.length) return null;
  const allow = Array.isArray(raw.allow) ? raw.allow : [];
  return { forbidden, allow };
}

export function validateAddedLinesStaticRules(addedLines, config, diags) {
  const rules = normalizedStaticRules(config);
  if (!rules) return;
  for (const { rel, line, text } of addedLines) {
    if (allowsLine(rel, text, rules.allow)) continue;
    for (const rule of rules.forbidden) {
      if (!matchForbidden(text, rule)) continue;
      diags.push(diag(rel, line, "STATIC_FORBIDDEN", `Added line matches forbidden pattern ${rule.label}`));
      break;
    }
  }
}