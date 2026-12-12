---
name: sdd-impl
description: Implement the current SDD issue from requirements, optional design, and verification. Use when the user runs /sdd-impl.
---

# sdd-impl

Docs directory: `__SDD_DOCS_DIR__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`. Stop when `requirements.md` is missing on a normal issue (quick issues use `/sdd-quick` without requirements).

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope setup` first. Read the issue documents plus the current specs and the issue delta together. Do not edit `__SDD_KNOWLEDGE_DIR__/specs/`, `decision/`, or `steering/`. When `verification-lock.json` exists, treat `verification.md`, `verification-lock.json`, and every path in its `## Locked files` section as **read-only**. Do not weaken, skip, delete, or rewrite those tests or checks to pass. If they are wrong, stop and report that verification must be revised through `/sdd-verify` with human approval.

## Execution

1. Implement from `requirements.md` and locked verification. When `design.md` exists, follow Requirements Traceability and Testing Strategy there. Work in dependency order when components depend on each other.
2. Run Local tests as you go. On a test failure, fix and rerun. Stop on the third failure on the same test area.
3. Stop and report when the design cannot be implemented as written.
4. Leave `## Manual verification` items unchecked for the person who performs them. When you also try the steps yourself, report which ones you tried and what you saw, separately from the steps left for the person.
5. Write CI and Staging tests, and do not run them. Put them where the project's CI or a named command runs them, outside the Local run, and report that command. When the project has no such place, say so in the report.

Refer to requirement ids only in test names and comments. Commit the implementation with the proposal Impact type. When the feature name starts with a tracker key, use that key as the commit scope and write the description in `__SDD_LANG__`. Stage the issue directory and the files this implementation changed. Do not use `git add -A` or `git add .`.

Before reporting completion, run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage impl --issue <feature>`. It runs `testCommand` from `sdd.config.json` when set, runs locked commands from `verification-lock.json` when present, checks locked file hashes, checks traceability ids against tests and locked files, and reports unchecked Manual verification items separately (notes, not failures). Do not check Manual verification automatically.

After you merge or rebase `__SDD_BASE_BRANCH__` (or resolve conflicts) on the feature branch, locked files may change without you editing `verification.md`. Do **not** run `check --stage relock` yourself. Stop, tell the person what changed, and ask them to run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage relock --issue <feature> --reason "<short reason>"` when they accept the new hashes.

When that check passes, ask whether to continue with **`/sdd-pr`** to print the pull request title and body. Do not run **`/sdd-pr`** unless the user agrees.

If steering does not match the code and the difference is outside this issue, finish the implementation and recommend `/sdd-steering`.

## Issue feedback (`feedback.md`)

Append to `__SDD_DOCS_DIR__/issues/<current-branch>/feedback.md` (create with `# Feedback` if missing). One entry per event: `## YYYY-MM-DD sdd-impl — <kind>` then a short summary. Commit `feedback.md` on the branch when you append. Do not read `knowledge/lessons/`.

Record when:

- Implementation stops after the third test failure: kind `test-stop`.
- You stop because the design cannot be implemented as written: kind `design-blocked`.
- Steering does not match the code and you recommend `/sdd-steering`: kind `steering-drift`.
- The same `check` diagnostic code appears again on this issue: kind `repeat-check` (include the code and count).