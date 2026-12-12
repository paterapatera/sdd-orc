import path from "node:path";
import { commitsTouchingPath, pathsChangedAfterCommit, resolveBaseRev } from "./git-diff.mjs";
import { diag } from "./util.mjs";
import { parseVerificationMarkdown, readVerificationLock, verificationPaths } from "./verification.mjs";

function hasFixFeedbackAllowingLockRewrite(feedbackText) {
  if (!feedbackText) return false;
  return /^## .+sdd-fix/m.test(feedbackText) && /-\s+Fix:/m.test(feedbackText);
}

export function validateVerificationLockRewrite(root, config, issue, files, opts, gitFn, diags) {
  const paths = verificationPaths(config, issue);
  const lockAbs = path.join(root, paths.lock);
  const lock = readVerificationLock(lockAbs);
  if (!lock || lock.invalid) return;
  const baseRef = opts.base || config.baseBranch || "main";
  const baseRev = resolveBaseRev(root, baseRef, gitFn);
  if (!baseRev) {
    diags.push(diag(
      paths.lock,
      1,
      "BASE_REF_UNRESOLVED",
      `Cannot resolve base ref "${baseRef}" for verification-lock rewrite checks; use fetch-depth: 0 in CI and ensure origin/${baseRef} or ${baseRef} exists`,
    ));
    return;
  }

  const headResult = gitFn(root, ["rev-parse", "HEAD"]);
  const headRev = headResult.status === 0 ? headResult.stdout.trim() : "HEAD";

  const lockCommits = commitsTouchingPath(root, baseRev, headRev, paths.lock, gitFn);
  if (lockCommits.length >= 2) {
    const allow = hasFixFeedbackAllowingLockRewrite(files.feedback);
    diags.push(diag(
      paths.lock,
      1,
      "VERIF_LOCK_REWRITTEN",
      allow
        ? `verification-lock.json was committed ${lockCommits.length} times on this branch; /sdd-fix recorded a verification change — confirm red-first evidence`
        : `verification-lock.json was rewritten ${lockCommits.length} times on this branch; lock should reflect verify-stage red-first, not post-impl edits`,
      { note: true },
    ));
  }

  const lastLockCommit = lockCommits[0] || lock.lockedAtCommit || "";
  if (!lastLockCommit) return;

  const parsed = parseVerificationMarkdown(files.verification || "");
  const watched = [paths.md, ...parsed.files];
  const changed = pathsChangedAfterCommit(root, lastLockCommit, headRev, watched, gitFn);
  for (const rel of changed) {
    diags.push(diag(
      rel,
      1,
      "VERIF_LOCK_REWRITTEN",
      `Changed after verification-lock.json was last written (${lastLockCommit.slice(0, 7)}): re-run /sdd-verify with human approval instead of rewriting locked verification in impl`,
      { note: true },
    ));
  }
}