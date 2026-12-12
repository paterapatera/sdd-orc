import fs from "node:fs";
import path from "node:path";
import { diag } from "./util.mjs";

const ENFORCED_BY_LINE = /^-\s+Enforced-by:\s*(.+)\s*$/gm;

export function parseEnforcedByLines(text) {
  const targets = [];
  if (!text) return targets;
  for (const match of text.matchAll(ENFORCED_BY_LINE)) {
    const value = match[1].trim();
    if (value) targets.push(value);
  }
  return targets;
}

function commandLeadingToken(command) {
  const trimmed = command.trim();
  if (!trimmed) return "";
  return trimmed.split(/\s+/)[0];
}

function commandLooksResolvable(root, command) {
  const leading = commandLeadingToken(command);
  if (!leading) return false;
  if (["node", "npm", "npx", "bun", "python", "python3", "make"].includes(leading)) return true;
  const abs = path.join(root, leading);
  if (fs.existsSync(abs)) return true;
  const pathEnv = process.env.PATH || "";
  for (const dir of pathEnv.split(path.delimiter).filter(Boolean)) {
    if (fs.existsSync(path.join(dir, leading))) return true;
  }
  const localBin = path.join(root, "node_modules", ".bin", leading);
  return fs.existsSync(localBin);
}

export function validateEnforcedByTarget(root, rel, line, target, diags) {
  const value = target.trim();
  if (!value) {
    diags.push(diag(rel, line, "KNOWLEDGE_ENFORCED", "Enforced-by target is empty"));
    return;
  }
  if (/\s/.test(value)) {
    if (commandLooksResolvable(root, value)) return;
    diags.push(diag(rel, line, "KNOWLEDGE_ENFORCED", `Enforced-by command target is not available: ${value}`));
    return;
  }
  const filePath = value.replace(/^\.\//, "");
  if (path.isAbsolute(filePath)) {
    diags.push(diag(rel, line, "KNOWLEDGE_ENFORCED", `Enforced-by path must be repository-relative: ${value}`));
    return;
  }
  const abs = path.join(root, filePath);
  if (!fs.existsSync(abs)) {
    diags.push(diag(rel, line, "KNOWLEDGE_ENFORCED", `Enforced-by path does not exist: ${value}`));
  }
}

export function validateDocumentEnforcedBy(root, rel, text, diags) {
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^-\s+Enforced-by:\s*(.+)\s*$/.exec(lines[index]);
    if (!match) continue;
    validateEnforcedByTarget(root, rel, index + 1, match[1], diags);
  }
}