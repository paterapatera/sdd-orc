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
      return { type: "regex", source: body, flags, label: entry, hint: "" };
    }
    return { type: "substring", value: entry, label: entry, hint: "" };
  }
  if (entry && typeof entry === "object" && typeof entry.pattern === "string") {
    const pattern = entry.pattern;
    const hint = typeof entry.hint === "string" ? entry.hint.trim() : "";
    if (pattern.startsWith("/") && pattern.lastIndexOf("/") > 0) {
      const last = pattern.lastIndexOf("/");
      const body = pattern.slice(1, last);
      const flags = pattern.slice(last + 1);
      return { type: "regex", source: body, flags, label: pattern, hint };
    }
    return { type: "substring", value: pattern, label: pattern, hint };
  }
  return null;
}

function regexFromRule(rule) {
  if (!rule || rule.type !== "regex") return null;
  try {
    return new RegExp(rule.source, rule.flags);
  } catch {
    return null;
  }
}

function matchForbidden(text, rule) {
  if (!rule) return false;
  if (rule.type === "substring") return text.includes(rule.value);
  const re = regexFromRule(rule);
  return re ? re.test(text) : false;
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

export function validateStaticRulesConfig(config, diags) {
  const raw = config?.staticRules;
  if (!raw || typeof raw !== "object") return;
  const forbiddenInput = Array.isArray(raw.forbidden) ? raw.forbidden : [];
  for (const entry of forbiddenInput) {
    const rule = parseForbiddenEntry(entry);
    if (!rule) {
      diags.push(diag("sdd.config.json", 1, "STATIC_CONFIG", "staticRules forbidden entry is invalid"));
      continue;
    }
    if (rule.type === "regex" && !regexFromRule(rule)) {
      diags.push(diag("sdd.config.json", 1, "STATIC_CONFIG", `staticRules forbidden regex is invalid: ${rule.label}`));
    }
  }
  const allow = Array.isArray(raw.allow) ? raw.allow : [];
  for (let index = 0; index < allow.length; index += 1) {
    const item = allow[index];
    if (!item || typeof item !== "object") {
      diags.push(diag("sdd.config.json", 1, "STATIC_CONFIG", `staticRules allow[${index}] must be an object`));
      continue;
    }
    if (!item.reason || typeof item.reason !== "string" || !item.reason.trim()) {
      diags.push(diag("sdd.config.json", 1, "STATIC_CONFIG", `staticRules allow[${index}] needs a non-empty reason`));
    }
  }
}

export function normalizedStaticRules(config) {
  const raw = config?.staticRules;
  if (!raw || typeof raw !== "object") return null;
  const forbiddenInput = Array.isArray(raw.forbidden) && raw.forbidden.length ? raw.forbidden : DEFAULT_FORBIDDEN;
  const forbidden = [];
  for (const entry of forbiddenInput) {
    const rule = parseForbiddenEntry(entry);
    if (!rule) continue;
    if (rule.type === "regex" && !regexFromRule(rule)) continue;
    forbidden.push(rule);
  }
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
      const hintSuffix = rule.hint ? ` — ${rule.hint}` : "";
      diags.push(diag(rel, line, "STATIC_FORBIDDEN", `Added line matches forbidden pattern ${rule.label}${hintSuffix}`));
      break;
    }
  }
}