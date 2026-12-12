import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { commandTimeoutMs, diag, SPAWN_MAX_BUFFER, spawnResultFailureMessage, truncateDiagDetail } from "./util.mjs";

export const VERIFICATION_LOCK_VERSION = 1;
export const VERIFICATION_MD = "verification.md";
export const VERIFICATION_LOCK_JSON = "verification-lock.json";

const CI_GUARD_RE = /\|\|\s*(?::|exit\s+0|true)(?:\s|;|$)|(?:^|[\s;|&(])(?:\$\{CI\}|\$CI\b|"\$CI"|\$\{STAGING_URL\}|\$STAGING_URL\b|process\.env\.(?:CI|STAGING_URL))/i;
const MISSING_DEPENDENCY_RE = /command not found|is not recognized as an internal or external command|enoent|cannot find module|cannot find package|err_module_not_found|modulenotfounderror|canceled due to missing packages|missing script/i;

export function isMissingDependencyFailure(status, detail) {
  if (status === 127) return true;
  return MISSING_DEPENDENCY_RE.test(detail);
}

export function verificationPaths(config, issue) {
  const base = `${config.docsDir}/issues/${issue}`;
  return {
    md: `${base}/${VERIFICATION_MD}`,
    lock: `${base}/${VERIFICATION_LOCK_JSON}`,
  };
}

function normalizePath(rel) {
  return rel.replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/\/+/g, "/");
}

function bulletValue(line) {
  const match = /^\s*[-*]\s+(.+?)\s*$/.exec(line);
  if (!match) return "";
  let value = match[1].trim();
  if (value.startsWith("`") && value.endsWith("`")) value = value.slice(1, -1);
  return value.trim();
}

export function parseVerificationMarkdown(text) {
  const commands = [];
  const files = [];
  let section = "";
  for (const line of text.split("\n")) {
    const h2 = /^##\s+(.+?)\s*$/.exec(line);
    if (h2) {
      const title = h2[1].trim().toLowerCase();
      if (title === "commands") section = "commands";
      else if (title === "locked files") section = "files";
      else section = "";
      continue;
    }
    if (!section || !/^\s*[-*]\s+/.test(line)) continue;
    const value = bulletValue(line);
    if (!value) continue;
    if (section === "commands") commands.push(value);
    else files.push(normalizePath(value));
  }
  return { commands, files };
}

export function manualVerificationDigestTexts(text) {
  return parseManualVerificationItems(text).map((item) => item.text).sort();
}

function definitionPayload(parsed, verificationText) {
  const payload = {
    commands: [...parsed.commands],
    files: [...parsed.files].sort(),
  };
  if (verificationText) {
    const manual = manualVerificationDigestTexts(verificationText);
    if (manual.length) payload.manual = manual;
  }
  return payload;
}

export function verificationDefinitionDigest(parsed, verificationText = "") {
  const body = JSON.stringify(definitionPayload(parsed, verificationText));
  return createHash("sha256").update(body).digest("hex");
}

export function legacyVerificationDefinitionDigest(parsed) {
  const body = JSON.stringify({
    commands: [...parsed.commands],
    files: [...parsed.files].sort(),
  });
  return createHash("sha256").update(body).digest("hex");
}

export function fileContentHash(root, rel) {
  const abs = path.join(root, rel);
  const buffer = fs.readFileSync(abs);
  return createHash("sha256").update(buffer).digest("hex");
}

export function buildVerificationLock(root, parsed, verificationText = "", extras = {}) {
  const files = {};
  for (const rel of parsed.files) {
    files[rel] = fileContentHash(root, rel);
  }
  const lock = {
    formatVersion: VERIFICATION_LOCK_VERSION,
    definitionSha256: verificationDefinitionDigest(parsed, verificationText),
    commands: [...parsed.commands],
    files,
  };
  if (extras.lockedAtCommit) lock.lockedAtCommit = extras.lockedAtCommit;
  if (extras.redEvidence) lock.redEvidence = extras.redEvidence;
  return lock;
}

export function readVerificationLock(lockPath) {
  if (!fs.existsSync(lockPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(lockPath, "utf8"));
  } catch {
    return { invalid: true };
  }
}

export function writeVerificationLock(lockPath, lock) {
  fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`);
}

function validateCommandCiGuards(command, mdPath, diags) {
  if (!CI_GUARD_RE.test(command)) return;
  diags.push(diag(mdPath, 1, "VERIF_COMMAND_CI_GUARD", `Command looks like a CI or staging bypass that may pass locally without real verification: ${command}`));
}

function commandLeadingExecutable(command) {
  let rest = command.trim();
  while (rest) {
    const env = /^([A-Za-z_][A-Za-z0-9_]*)=/.exec(rest);
    if (env) {
      rest = rest.slice(env[0].length).trimStart();
      continue;
    }
    const token = /^(['"])(.*?)\1|^([^\s;&|]+)/.exec(rest);
    if (!token) return "";
    return (token[2] || token[3] || "").trim();
  }
  return "";
}

function executableResolvable(root, name) {
  if (!name) return true;
  if (name.includes("/") || name.startsWith(".")) {
    return fs.existsSync(path.resolve(root, name));
  }
  if (process.platform === "win32") {
    for (const ext of ["", ".exe", ".cmd", ".bat"]) {
      const candidate = path.join(root, "node_modules", ".bin", `${name}${ext}`);
      if (fs.existsSync(candidate)) return true;
    }
    return false;
  }
  const pathEnv = process.env.PATH || "";
  for (const dir of pathEnv.split(path.delimiter).filter(Boolean)) {
    const candidate = path.join(dir, name);
    if (fs.existsSync(candidate)) return true;
  }
  const localBin = path.join(root, "node_modules", ".bin", name);
  if (fs.existsSync(localBin)) return true;
  return false;
}

export function noteMissingVerificationExecutables(root, commands, mdPath, diags) {
  for (const command of commands) {
    const exe = commandLeadingExecutable(command);
    if (exe === "node" || exe === "npm" || exe === "npx") continue;
    if (executableResolvable(root, exe)) continue;
    diags.push(diag(mdPath, 1, "VERIF_COMMAND_MISSING", `Leading executable may be missing from PATH or node_modules/.bin: ${exe}`, { note: true }));
  }
}

function pathSegmentsInvalid(rel) {
  if (!rel) return true;
  if (path.isAbsolute(rel) || rel.includes("\\")) return true;
  return rel.split("/").some((segment) => segment === ".." || segment === ".");
}

function lockedFileInsideRepo(root, rel, mdPath, diags) {
  if (!fs.existsSync(path.join(root, rel))) return true;
  let rootReal;
  let fileReal;
  try {
    rootReal = fs.realpathSync(root);
    fileReal = fs.realpathSync(path.join(root, rel));
  } catch {
    return true;
  }
  if (fileReal !== rootReal && !fileReal.startsWith(`${rootReal}${path.sep}`)) {
    diags.push(diag(mdPath, 1, "VERIF_PATH", `Locked file path escapes the repository: ${rel}`));
    return false;
  }
  return true;
}

function validateParsedShape(parsed, mdPath, diags, verificationText = "") {
  const manual = verificationText ? manualVerificationDigestTexts(verificationText) : [];
  if (!parsed.commands.length && !parsed.files.length && !manual.length) {
    diags.push(diag(mdPath, 1, "VERIF_EMPTY", "Mechanical verification needs at least one command, locked file, or manual verification item"));
    return false;
  }
  const seen = new Set();
  for (const rel of parsed.files) {
    if (!rel || pathSegmentsInvalid(rel)) {
      diags.push(diag(mdPath, 1, "VERIF_PATH", `Locked file path is invalid: ${rel || "(empty)"}`));
      return false;
    }
    if (seen.has(rel)) {
      diags.push(diag(mdPath, 1, "VERIF_PATH", `Duplicate locked file path: ${rel}`));
      return false;
    }
    seen.add(rel);
  }
  return true;
}

function validateParsedShapePaths(root, parsed, mdPath, diags) {
  let ok = true;
  for (const rel of parsed.files) {
    if (!lockedFileInsideRepo(root, rel, mdPath, diags)) ok = false;
  }
  return ok;
}

function validateParsedCommands(parsed, mdPath, diags) {
  for (const command of parsed.commands) {
    if (!command.trim()) {
      diags.push(diag(mdPath, 1, "VERIF_COMMAND", "Empty command in Commands"));
      return false;
    }
    validateCommandCiGuards(command, mdPath, diags);
  }
  return true;
}

export function validateVerificationMarkdown(text, mdPath, diags, options = {}) {
  if (!/^#\s+Mechanical verification\s*$/m.test(text)) {
    diags.push(diag(mdPath, 1, "VERIF_HEADING", "verification.md must start with # Mechanical verification"));
    return null;
  }
  const parsed = parseVerificationMarkdown(text);
  if (!validateParsedShape(parsed, mdPath, diags, text)) return null;
  if (options.root && !validateParsedShapePaths(options.root, parsed, mdPath, diags)) return null;
  if (!validateParsedCommands(parsed, mdPath, diags)) return null;
  return parsed;
}

function hasBlockingVerificationError(diags) {
  return diags.some((item) => !item.note && item.rule.startsWith("VERIF_"));
}

export function validateVerificationLockFile(lock, lockPath, diags) {
  if (!lock || lock.invalid) {
    diags.push(diag(lockPath, 1, "VERIF_LOCK_INVALID", "verification-lock.json is missing or not valid JSON"));
    return false;
  }
  if (Number(lock.formatVersion) !== VERIFICATION_LOCK_VERSION) {
    diags.push(diag(lockPath, 1, "VERIF_LOCK_VERSION", `Unsupported verification-lock.json formatVersion ${lock.formatVersion}`));
    return false;
  }
  if (!lock.definitionSha256 || typeof lock.definitionSha256 !== "string") {
    diags.push(diag(lockPath, 1, "VERIF_LOCK_INVALID", "verification-lock.json is missing definitionSha256"));
    return false;
  }
  return true;
}

export function validateVerificationFilesExist(root, parsed, mdPath, diags) {
  let ok = true;
  for (const rel of parsed.files) {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs) || fs.statSync(abs).isDirectory()) {
      diags.push(diag(mdPath, 1, "VERIF_FILE_MISSING", `Locked file does not exist yet: ${rel}`));
      ok = false;
    }
  }
  return ok;
}

export function parseManualVerificationItems(text) {
  const items = [];
  if (!text) return items;
  let section = false;
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const h2 = /^##\s+(.+?)\s*$/.exec(line);
    if (h2) {
      section = h2[1].trim().toLowerCase() === "manual verification";
      continue;
    }
    if (!section) continue;
    const item = /^\s*-\s+\[([ xX])\]\s+(.+?)\s*$/.exec(line);
    if (item) items.push({ done: item[1].toLowerCase() === "x", text: item[2].trim(), line: index + 1 });
  }
  return items;
}

export function isVerifyStage(stage) {
  return stage === "verify" || stage === "verification";
}

export function isRelockStage(stage) {
  return stage === "relock";
}

function lockDefinitionMatches(lock, parsed, verificationText) {
  const digest = verificationDefinitionDigest(parsed, verificationText);
  return digest === lock.definitionSha256 || legacyVerificationDefinitionDigest(parsed) === lock.definitionSha256;
}

function collectChangedLockedFiles(root, oldLock, parsed) {
  const oldFiles = oldLock.files && typeof oldLock.files === "object" ? oldLock.files : {};
  const changed = new Set();
  for (const rel of parsed.files) {
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) continue;
    const current = fileContentHash(root, rel);
    if (oldFiles[rel] !== current) changed.add(rel);
    else if (!Object.hasOwn(oldFiles, rel)) changed.add(rel);
  }
  return [...changed].sort();
}

function lockDefinitionChanged(lock, parsed, verificationText) {
  if (!lockDefinitionMatches(lock, parsed, verificationText)) return true;
  if (JSON.stringify(lock.commands) !== JSON.stringify(parsed.commands)) return true;
  const lockFiles = lock.files && typeof lock.files === "object" ? lock.files : {};
  const parsedSet = new Set(parsed.files);
  for (const rel of Object.keys(lockFiles)) {
    if (!parsedSet.has(rel)) return true;
  }
  for (const rel of parsed.files) {
    if (!Object.hasOwn(lockFiles, rel)) return true;
  }
  return false;
}

export function relockVerification(root, config, issue, verificationText, reason, diags) {
  const paths = verificationPaths(config, issue);
  const lockAbs = path.join(root, paths.lock);
  const oldLock = readVerificationLock(lockAbs);
  if (!oldLock || oldLock.invalid) {
    if (!fs.existsSync(lockAbs)) {
      diags.push(diag(paths.lock, 1, "VERIF_LOCK_MISSING", "Run check --stage verify after verification.md is final to create verification-lock.json before relock"));
    } else {
      validateVerificationLockFile(oldLock, paths.lock, diags);
    }
    return false;
  }
  if (!validateVerificationLockFile(oldLock, paths.lock, diags)) return false;

  const trimmedReason = typeof reason === "string" ? reason.trim() : "";
  if (!trimmedReason) {
    diags.push(diag("sdd.mjs", 1, "VERIF_RELOCK_REASON", "check --stage relock requires --reason with a non-empty explanation"));
    return false;
  }

  const parsed = validateVerificationMarkdown(verificationText, paths.md, diags, { root });
  if (!parsed) return false;
  if (!validateVerificationFilesExist(root, parsed, paths.md, diags)) return false;
  noteMissingVerificationExecutables(root, parsed.commands, paths.md, diags);
  if (hasBlockingVerificationError(diags)) return false;

  const changedFiles = collectChangedLockedFiles(root, oldLock, parsed);
  const definitionChanged = lockDefinitionChanged(oldLock, parsed, verificationText);

  const newLock = buildVerificationLock(root, parsed, verificationText);
  if (oldLock.lockedAtCommit) newLock.lockedAtCommit = oldLock.lockedAtCommit;
  if (oldLock.redEvidence) newLock.redEvidence = oldLock.redEvidence;
  const relocks = Array.isArray(oldLock.relocks) ? [...oldLock.relocks] : [];
  relocks.push({
    at: new Date().toISOString(),
    reason: trimmedReason,
    changedFiles,
    definitionChanged,
  });
  newLock.relocks = relocks;
  writeVerificationLock(lockAbs, newLock);

  if (changedFiles.length) {
    diags.push(diag(paths.lock, 1, "VERIF_RELOCK_FILES", `Updated hashes for changed locked files: ${changedFiles.join(", ")}`, { note: true }));
  } else {
    diags.push(diag(paths.lock, 1, "VERIF_RELOCK_FILES", "No locked file content changes; refreshed verification-lock.json", { note: true }));
  }
  if (definitionChanged) {
    diags.push(diag(paths.md, 1, "VERIF_RELOCK_DEFINITION", "verification.md definition differs from the previous lock; lock was updated to match verification.md", { note: true }));
  }
  diags.push(diag(paths.lock, 1, "VERIF_RELOCKED", "Wrote verification-lock.json after explicit relock", { note: true }));
  return true;
}

function currentHeadCommit(root) {
  const result = spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : "";
}

export function recordVerificationRedEvidence(root, commands, config = {}) {
  const timeout = commandTimeoutMs(config);
  const recorded = [];
  let sawFailure = false;
  for (const command of commands) {
    const shell = process.platform === "win32" ? "cmd.exe" : "/bin/sh";
    const args = process.platform === "win32" ? ["/d", "/s", "/c", command] : ["-c", command];
    const result = spawnSync(shell, args, { cwd: root, encoding: "utf8", maxBuffer: SPAWN_MAX_BUFFER, timeout });
    const exitCode = result.error?.code === "ETIMEDOUT" ? -1 : (result.status ?? 1);
    if (exitCode !== 0) {
      sawFailure = true;
      recorded.push({
        command,
        exitCode,
        recordedAt: new Date().toISOString(),
      });
    }
  }
  return { sawFailure, recorded };
}

export function lockVerification(root, config, issue, verificationText, diags, options = {}) {
  const paths = verificationPaths(config, issue);
  const parsed = validateVerificationMarkdown(verificationText, paths.md, diags, { root });
  if (!parsed) return false;
  if (!validateVerificationFilesExist(root, parsed, paths.md, diags)) return false;
  noteMissingVerificationExecutables(root, parsed.commands, paths.md, diags);
  let redEvidence;
  if (options.recordRed && parsed.commands.length) {
    const red = recordVerificationRedEvidence(root, parsed.commands, config);
    if (red.recorded.length) {
      redEvidence = red.recorded;
      for (const item of red.recorded) {
        diags.push(diag(paths.md, 1, "VERIF_RED_RECORDED", `Recorded red evidence for command exit ${item.exitCode}: ${item.command}`, { note: true }));
      }
    }
  }
  if (hasBlockingVerificationError(diags) && !(options.recordRed && redEvidence?.length)) return false;
  const extras = { lockedAtCommit: currentHeadCommit(root) };
  if (redEvidence) extras.redEvidence = redEvidence;
  const lock = buildVerificationLock(root, parsed, verificationText, extras);
  writeVerificationLock(path.join(root, paths.lock), lock);
  diags.push(diag(paths.lock, 1, "VERIF_LOCKED", "Wrote verification-lock.json from verification.md", { note: true }));
  return true;
}

export function validateVerificationLockIntegrity(root, config, issue, verificationText, diags) {
  const paths = verificationPaths(config, issue);
  const lockAbs = path.join(root, paths.lock);
  const lock = readVerificationLock(lockAbs);
  if (!validateVerificationLockFile(lock, paths.lock, diags)) return;
  const parsed = parseVerificationMarkdown(verificationText);
  if (!parsed.commands.length && !parsed.files.length && !manualVerificationDigestTexts(verificationText).length) return;
  const digest = verificationDefinitionDigest(parsed, verificationText);
  if (digest !== lock.definitionSha256 && legacyVerificationDefinitionDigest(parsed) !== lock.definitionSha256) {
    diags.push(diag(paths.md, 1, "VERIF_LOCK_DEFINITION", "verification.md changed after lock; re-run /sdd-verify and check --stage verify with human approval"));
    return;
  }
  if (JSON.stringify(lock.commands) !== JSON.stringify(parsed.commands)) {
    diags.push(diag(paths.lock, 1, "VERIF_LOCK_DEFINITION", "verification-lock.json does not match verification.md commands"));
    return;
  }
  const lockFiles = lock.files && typeof lock.files === "object" ? lock.files : {};
  for (const rel of parsed.files) {
    const expected = lockFiles[rel];
    if (!expected) {
      diags.push(diag(paths.lock, 1, "VERIF_LOCK_DEFINITION", `verification-lock.json has no hash for ${rel}`));
      continue;
    }
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) {
      diags.push(diag(rel, 1, "VERIF_LOCK_TAMPERED", `Locked file was removed: ${rel}`));
      continue;
    }
    const current = fileContentHash(root, rel);
    if (current !== expected) {
      diags.push(diag(rel, 1, "VERIF_LOCK_TAMPERED", `Locked file content changed after verification was locked: ${rel}`));
    }
  }
  for (const rel of Object.keys(lockFiles)) {
    if (!parsed.files.includes(rel)) {
      diags.push(diag(paths.lock, 1, "VERIF_LOCK_DEFINITION", `verification-lock.json lists file not in verification.md: ${rel}`));
    }
  }
}

export function refreshVerificationLockHashesAfterRewrite(root, config, issue, rewrittenRelPaths) {
  const paths = verificationPaths(config, issue);
  const lockAbs = path.join(root, paths.lock);
  const lock = readVerificationLock(lockAbs);
  if (!lock || lock.invalid || !lock.files || typeof lock.files !== "object") return false;
  const normalized = new Set(rewrittenRelPaths.map((rel) => normalizePath(rel)));
  let changed = false;
  for (const rel of normalized) {
    if (!Object.hasOwn(lock.files, rel)) continue;
    const abs = path.join(root, rel);
    if (!fs.existsSync(abs)) continue;
    const hash = fileContentHash(root, rel);
    if (lock.files[rel] !== hash) {
      lock.files[rel] = hash;
      changed = true;
    }
  }
  if (changed) writeVerificationLock(lockAbs, lock);
  return changed;
}

export function runVerificationCommands(root, commands, diags, config = {}) {
  const timeout = commandTimeoutMs(config);
  for (const command of commands) {
    const shell = process.platform === "win32" ? "cmd.exe" : "/bin/sh";
    const args = process.platform === "win32" ? ["/d", "/s", "/c", command] : ["-c", command];
    const result = spawnSync(shell, args, { cwd: root, encoding: "utf8", maxBuffer: SPAWN_MAX_BUFFER, timeout });
    const failure = spawnResultFailureMessage(result, "Mechanical verification command failed");
    if (failure) {
      const rawDetail = `${result.stdout || ""}${result.stderr || ""}`.trim();
      const detail = rawDetail ? truncateDiagDetail(rawDetail) : "";
      let message = `${failure}: ${command}`;
      if (result.error?.code === "ETIMEDOUT") {
        message = `Mechanical verification command timed out after ${timeout}ms: ${command}`;
      } else if ((result.status ?? 1) !== 0 && isMissingDependencyFailure(result.status ?? 1, rawDetail)) {
        message = `${message}. A required tool or dependency may be missing; install dependencies (for example npm install) or add the missing command or package to your environment`;
      }
      diags.push(diag("verification.md", 1, "VERIF_COMMAND_FAIL", message, detail ? { detail } : {}));
    }
  }
}

export function lockedVerificationCommands(root, config, issue) {
  const paths = verificationPaths(config, issue);
  const lock = readVerificationLock(path.join(root, paths.lock));
  if (!lock || lock.invalid || !Array.isArray(lock.commands)) return [];
  return lock.commands.map((command) => command.trim()).filter(Boolean);
}


export function verificationIssueState(files) {
  const hasMd = Boolean(files.verification);
  const hasLock = Boolean(files.verificationLock);
  return { hasMd, hasLock };
}