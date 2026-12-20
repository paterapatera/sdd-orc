import fs from "node:fs";
import path from "node:path";
import { diag } from "./util.mjs";

const MARKER_RE = /\bPROTO-TEMP\b/;
const SKIP_DIRS = new Set([".git", "node_modules"]);
const FALLBACK_BUILD_DIRS = new Set(["dist", "build", "out", ".next", "coverage", "target"]);
const LOCKFILE_NAMES = new Set([
  "package-lock.json",
  "npm-shrinkwrap.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lock",
  "bun.lockb",
]);

export const PROTO_TEMP_ALLOW_PHASES = new Set(["init", "prototype", "proposal", "verification", "reverse"]);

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
  if (FALLBACK_BUILD_DIRS.has(base)) return true;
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

export function protoTempEnforceWithoutIssue(stage, issuePhases) {
  const normalizedStage = stage || "";
  if (normalizedStage === "impl" || normalizedStage === "close") return true;
  let anyAllowPhase = false;
  for (const phase of issuePhases) {
    if (protoTempEnforced(normalizedStage, phase)) return true;
    if (PROTO_TEMP_ALLOW_PHASES.has(phase)) anyAllowPhase = true;
  }
  return !anyAllowPhase;
}

function scanFileForMarkers(root, rel, config, diags) {
  if (protoTempScanExcluded(rel, config)) return;
  const abs = path.join(root, ...rel.split("/"));
  let stat;
  try {
    stat = fs.statSync(abs);
  } catch {
    return;
  }
  if (!stat.isFile()) return;
  let buffer;
  try {
    buffer = fs.readFileSync(abs);
  } catch {
    return;
  }
  if (buffer.includes(0)) return;
  const lines = buffer.toString("utf8").replace(/\r\n/g, "\n").split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    if (!MARKER_RE.test(lines[index])) continue;
    diags.push(diag(rel, index + 1, "PROTO_TEMP_REMAINING", "Remove PROTO-TEMP prototype markers before implementation merge"));
  }
}

function listGitScanPaths(root, git) {
  if (!fs.existsSync(path.join(root, ".git"))) return null;
  const result = git(root, ["ls-files", "--cached", "--others", "--exclude-standard", "-z"]);
  if (result.status !== 0) return null;
  return result.stdout.split("\0").filter(Boolean);
}

function scanProtoTempMarkersWalk(root, config, diags) {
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
      scanFileForMarkers(root, rel, config, diags);
    }
  };
  visit(root, "");
}

export function scanProtoTempMarkers(root, config, diags, git) {
  const paths = git ? listGitScanPaths(root, git) : null;
  if (paths) {
    for (const rel of paths) scanFileForMarkers(root, rel.replace(/\\/g, "/"), config, diags);
    return;
  }
  scanProtoTempMarkersWalk(root, config, diags);
}