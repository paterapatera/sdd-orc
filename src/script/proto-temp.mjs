import fs from "node:fs";
import path from "node:path";
import { diag } from "./util.mjs";

const MARKER_RE = /\bPROTO-TEMP\b/;
const SKIP_DIRS = new Set([".git", "node_modules"]);
const LOCKFILE_NAMES = new Set([
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lock",
  "bun.lockb",
]);

const PROTO_TEMP_ALLOW_PHASES = new Set(["init", "prototype", "proposal", "verification", "reverse"]);

export function protoTempScanExcluded(rel, config) {
  const normalized = rel.replace(/\\/g, "/").replace(/^\.\/+/, "");
  if (!normalized) return false;
  if (normalized === "sdd.config.json") return true;
  const docsDir = (config.docsDir || "docs").replace(/\/+$/, "");
  if (normalized === docsDir || normalized.startsWith(`${docsDir}/`)) return true;
  for (const dir of config.skillsDir || [".agents"]) {
    const skillsRoot = `${dir.replace(/\/+$/, "")}/skills`;
    if (normalized === skillsRoot || normalized.startsWith(`${skillsRoot}/`)) return true;
  }
  const base = path.posix.basename(normalized);
  if (LOCKFILE_NAMES.has(base)) return true;
  return false;
}

function skillsRoots(config) {
  return (config.skillsDir || [".agents"]).map((dir) => `${dir.replace(/\/+$/, "")}/skills`);
}

export function protoTempDirSkipped(rel, config) {
  const normalized = rel.replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/\/+$/, "");
  const base = path.posix.basename(normalized);
  if (SKIP_DIRS.has(base) || SKIP_DIRS.has(normalized)) return true;
  const docsDir = (config.docsDir || "docs").replace(/\/+$/, "");
  if (normalized === docsDir || normalized.startsWith(`${docsDir}/`)) return true;
  for (const skillsRoot of skillsRoots(config)) {
    if (normalized === skillsRoot || normalized.startsWith(`${skillsRoot}/`)) return true;
  }
  return false;
}

export function protoTempEnforced(stage, phase) {
  if (stage === "impl" || stage === "close") return true;
  if (stage === "verify" || stage === "verification" || stage === "relock") return false;
  return !PROTO_TEMP_ALLOW_PHASES.has(phase);
}

export function scanProtoTempMarkers(root, config, diags) {
  const visit = (absDir, relDir) => {
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (protoTempDirSkipped(rel, config)) continue;
        visit(path.join(absDir, entry.name), rel);
        continue;
      }
      if (!entry.isFile()) continue;
      if (protoTempScanExcluded(rel, config)) continue;
      let buffer;
      try {
        buffer = fs.readFileSync(path.join(absDir, entry.name));
      } catch {
        continue;
      }
      if (buffer.includes(0)) continue;
      const lines = buffer.toString("utf8").replace(/\r\n/g, "\n").split("\n");
      for (let index = 0; index < lines.length; index += 1) {
        if (!MARKER_RE.test(lines[index])) continue;
        diags.push(diag(rel, index + 1, "PROTO_TEMP_REMAINING", "Remove PROTO-TEMP prototype markers before implementation merge"));
      }
    }
  };
  visit(root, "");
}