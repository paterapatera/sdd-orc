import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { diag } from "./util.mjs";

export const VERIFICATION_LOCK_VERSION = 1;
export const VERIFICATION_MD = "verification.md";
export const VERIFICATION_LOCK_JSON = "verification-lock.json";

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
  const match = /^\s*-\s+(.+?)\s*$/.exec(line);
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
    if (!section || !/^\s*-\s+/.test(line)) continue;
    const value = bulletValue(line);
    if (!value) continue;
    if (section === "commands") commands.push(value);
    else files.push(normalizePath(value));
  }
  return { commands, files };
}

export function verificationDefinitionDigest(parsed) {
  const body = JSON.stringify({
    commands: [...parsed.commands],
    files: [...parsed.files].sort(),
  });
  return createHash("sha256").update(body).digest("hex");
}

function fileContentHash(root, rel) {
  const abs = path.join(root, rel);
  const buffer = fs.readFileSync(abs);
  return createHash("sha256").update(buffer).digest("hex");
}

export function buildVerificationLock(root, parsed) {
  const files = {};
  for (const rel of parsed.files) {
    files[rel] = fileContentHash(root, rel);
  }
  return {
    formatVersion: VERIFICATION_LOCK_VERSION,
    definitionSha256: verificationDefinitionDigest(parsed),
    commands: [...parsed.commands],
    files,
  };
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

function validateParsedShape(parsed, mdPath, diags) {
  if (!parsed.commands.length && !parsed.files.length) {
    diags.push(diag(mdPath, 1, "VERIF_EMPTY", "Mechanical verification needs at least one command or locked file"));
    return false;
  }
  const seen = new Set();
  for (const rel of parsed.files) {
    if (!rel || rel.includes("..") || path.isAbsolute(rel)) {
      diags.push(diag(mdPath, 1, "VERIF_PATH", `Locked file path is invalid: ${rel || "(empty)"}`));
      return false;
    }
    if (seen.has(rel)) {
      diags.push(diag(mdPath, 1, "VERIF_PATH", `Duplicate locked file path: ${rel}`));
      return false;
    }
    seen.add(rel);
  }
  for (const command of parsed.commands) {
    if (!command.trim()) {
      diags.push(diag(mdPath, 1, "VERIF_COMMAND", "Empty command in Commands"));
      return false;
    }
  }
  return true;
}

export function validateVerificationMarkdown(text, mdPath, diags) {
  if (!/^#\s+Mechanical verification\s*$/m.test(text)) {
    diags.push(diag(mdPath, 1, "VERIF_HEADING", "verification.md must start with # Mechanical verification"));
    return null;
  }
  const parsed = parseVerificationMarkdown(text);
  if (!validateParsedShape(parsed, mdPath, diags)) return null;
  return parsed;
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

export function lockVerification(root, config, issue, verificationText, diags) {
  const paths = verificationPaths(config, issue);
  const parsed = validateVerificationMarkdown(verificationText, paths.md, diags);
  if (!parsed) return false;
  if (!validateVerificationFilesExist(root, parsed, paths.md, diags)) return false;
  const lock = buildVerificationLock(root, parsed);
  writeVerificationLock(path.join(root, paths.lock), lock);
  diags.push(diag(paths.lock, 1, "VERIF_LOCKED", "Wrote verification-lock.json from verification.md", { note: true }));
  return true;
}

export function validateVerificationLockIntegrity(root, config, issue, verificationText, diags) {
  const paths = verificationPaths(config, issue);
  const lockAbs = path.join(root, paths.lock);
  const lock = readVerificationLock(lockAbs);
  if (!validateVerificationLockFile(lock, paths.lock, diags)) return;
  const parsed = validateVerificationMarkdown(verificationText, paths.md, diags);
  if (!parsed) return;
  const digest = verificationDefinitionDigest(parsed);
  if (digest !== lock.definitionSha256) {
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

export function runVerificationCommands(root, commands, diags) {
  for (const command of commands) {
    const shell = process.platform === "win32" ? "cmd.exe" : "/bin/sh";
    const args = process.platform === "win32" ? ["/d", "/s", "/c", command] : ["-c", command];
    const result = spawnSync(shell, args, { cwd: root, encoding: "utf8" });
    if ((result.status ?? 1) !== 0) {
      const detail = `${result.stdout || ""}${result.stderr || ""}`.trim();
      diags.push(diag("verification.md", 1, "VERIF_COMMAND_FAIL", `Mechanical verification command failed with exit ${result.status ?? 1}: ${command}`, detail ? { detail } : {}));
    }
  }
}

export function verificationIssueState(files) {
  const hasMd = Boolean(files.verification);
  const hasLock = Boolean(files.verificationLock);
  return { hasMd, hasLock };
}