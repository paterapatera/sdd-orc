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

function packageScripts(root) {
  const pkgPath = path.join(root, "package.json");
  if (!fs.existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    if (!pkg.scripts || typeof pkg.scripts !== "object") return {};
    return pkg.scripts;
  } catch {
    return null;
  }
}

function npmScriptNameFromCommand(command) {
  const trimmed = command.trim();
  const npmRun = /^npm\s+run\s+(\S+)/.exec(trimmed);
  if (npmRun) return npmRun[1];
  if (/^npm\s+test(?:\s|$)/.test(trimmed)) return "test";
  const bunRun = /^bun\s+run\s+(\S+)/.exec(trimmed);
  if (bunRun) return bunRun[1];
  return null;
}

function commandLooksResolvable(root, command) {
  const scriptName = npmScriptNameFromCommand(command);
  if (scriptName !== null) {
    const scripts = packageScripts(root);
    if (scripts === null) return true;
    return Object.prototype.hasOwnProperty.call(scripts, scriptName);
  }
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
    const scriptName = npmScriptNameFromCommand(value);
    if (scriptName !== null) {
      diags.push(diag(rel, line, "KNOWLEDGE_ENFORCED", `Enforced-by npm script is missing from package.json: ${scriptName}`));
      return;
    }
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