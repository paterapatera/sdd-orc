---
name: sdd-impl
description: Implement the current SDD issue from requirements, optional design, and verification. Use when the user runs /sdd-impl.
---

# sdd-impl

Docs directory: `__SDD_DOCS_DIR__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`. Stop when `requirements.md` is missing on a normal issue (quick issues use `/sdd-quick` without requirements).

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope setup` first. Read the issue documents plus the current specs and the issue delta together. Do not edit `__SDD_KNOWLEDGE_DIR__/specs/`, `decision/`, or `steering/`. When `verification-lock.json` exists, treat `verification.md`, `verification-lock.json`, and every path under `## Locked files` as **read-only** — do not weaken tests or checks to pass. Revise verification only through `/sdd-verify` with human approval. After a merge or rebase of **`__SDD_BASE_BRANCH__`**, if locked file contents changed, do **not** run `check --stage relock` yourself; ask the person to run it with `--reason` and commit the lock before you continue.

## Execution

1. Implement from `requirements.md` and locked verification; when `design.md` exists, follow Requirements Traceability and Testing Strategy there.
2. Run Local tests as you go; on failure fix and rerun. Stop on the third failure on the same test area. Stop and report when the design cannot be implemented as written.
3. Leave `## Manual verification` unchecked for the person who performs them (report separately any steps you tried yourself). Add CI and Staging tests without running them; name the command or CI job that will run them, or say the project has no such place.

Refer to requirement ids only in test names and comments. Commit with the proposal Impact type (tracker key as scope when the feature name has one; description in `__SDD_LANG__`). Stage the issue directory and changed files only — not `git add -A` or `git add .`.

Before reporting completion, run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage impl --issue <feature>` (locked commands, hashes, traceability; Manual verification is reported as notes only). When it passes, ask whether to continue with **`/sdd-pr`**. Do not run **`/sdd-pr`** unless the user agrees.

If steering does not match the code and the difference is outside this issue, finish the implementation and recommend `/sdd-steering`.

## Issue feedback (`feedback.md`)

Append to `__SDD_DOCS_DIR__/issues/<current-branch>/feedback.md` (create with `# Feedback` if missing). One entry per event: `## YYYY-MM-DD sdd-impl — <kind>` then a short summary. Commit `feedback.md` on the branch when you append. Do not read `knowledge/lessons/`.

Record when:

- Implementation stops after the third test failure: kind `test-stop`.
- You stop because the design cannot be implemented as written: kind `design-blocked`.
- Steering does not match the code and you recommend `/sdd-steering`: kind `steering-drift`.
- The same `check` diagnostic code appears again on this issue: kind `repeat-check` (include the code and count).