export function resolveBaseRev(root, baseRef, gitFn) {
  const verified = gitFn(root, ["rev-parse", "--verify", baseRef]);
  if (verified.status !== 0) return "";
  return verified.stdout.trim();
}

export function mergeBase(root, baseRev, headRev, gitFn) {
  const result = gitFn(root, ["merge-base", baseRev, headRev || "HEAD"]);
  if (result.status !== 0) return "";
  return result.stdout.trim();
}

/**
 * @returns {{ rel: string, line: number, text: string }[]}
 */
export function addedLinesSince(root, baseRef, gitFn, pathFilter = null) {
  const baseRev = resolveBaseRev(root, baseRef, gitFn);
  if (!baseRev) return [];
  const head = gitFn(root, ["rev-parse", "HEAD"]);
  const headRev = head.status === 0 ? head.stdout.trim() : "HEAD";
  const merge = mergeBase(root, baseRev, headRev, gitFn) || baseRev;
  const diff = gitFn(root, ["diff", "-U0", `${merge}..${headRev}`, "--"]);
  if (diff.status !== 0) return [];
  return parseUnifiedDiffAdded(diff.stdout || "", pathFilter);
}

export function parseUnifiedDiffAdded(diffText, pathFilter = null) {
  const lines = [];
  let rel = "";
  let newLine = 0;
  for (const raw of diffText.split("\n")) {
    const file = /^diff --git a\/(.+?) b\//.exec(raw);
    if (file) {
      rel = file[1];
      newLine = 0;
      continue;
    }
    const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/.exec(raw);
    if (hunk) {
      newLine = Number(hunk[1]);
      continue;
    }
    if (!rel) continue;
    if (pathFilter && !pathFilter(rel)) continue;
    if (raw.startsWith("+++") || raw.startsWith("---")) continue;
    if (raw.startsWith("+") && !raw.startsWith("+++")) {
      lines.push({ rel, line: newLine, text: raw.slice(1) });
      newLine += 1;
      continue;
    }
    if (raw.startsWith("-") && !raw.startsWith("---")) continue;
    if (raw.startsWith(" ")) newLine += 1;
  }
  return lines;
}

export function commitTouchesPath(root, commit, relPath, gitFn) {
  const result = gitFn(root, ["diff-tree", "--no-commit-id", "--name-only", "-r", commit, "--", relPath]);
  if (result.status !== 0) return false;
  return result.stdout.split("\n").some((line) => line.trim() === relPath);
}

export function commitsTouchingPath(root, baseRef, headRef, relPath, gitFn) {
  const range = headRef ? `${baseRef}..${headRef}` : `${baseRef}..HEAD`;
  const result = gitFn(root, ["log", "--format=%H", range, "--", relPath]);
  if (result.status !== 0) return [];
  return result.stdout.split("\n").map((line) => line.trim()).filter(Boolean);
}

export function pathsChangedAfterCommit(root, afterCommit, headRef, relPaths, gitFn) {
  const head = headRef || "HEAD";
  const changed = [];
  for (const rel of relPaths) {
    const result = gitFn(root, ["log", "--format=%H", `${afterCommit}..${head}`, "--", rel]);
    if (result.status === 0 && result.stdout.trim()) changed.push(rel);
  }
  return changed;
}