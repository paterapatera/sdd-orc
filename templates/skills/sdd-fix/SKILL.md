---
name: sdd-fix
description: Apply a review comment, defect, or requirement change before close. Use when the user runs /sdd-fix.
---

# sdd-fix

Docs directory: `__SDD_DOCS_DIR__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`. Stop when `requirements.md` is missing on a normal issue (quick issues use proposal only). Run setup check first.

## Level

Judge by whether the expected behavior is already written.

| Level | Meaning | Documents | Confirmation |
|---|---|---|---|
| L0 | Implementation disagrees with correct documents | implementation only | none |
| L1 | Requirements are right and the design is wrong | research and design when present, verification when used | required |
| L2 | Requirements are wrong | requirements, research when needed, design when used, verification when used | required |
| L3 | What Changes, Out of Scope, or Impact changes | proposal through verification | required |

For L1 and above, show one plan covering the level, each document, and the reason. The user accepts, edits, or cancels that whole plan once. Then edit from upstream to downstream using the same rules as the skill that created each document. A new interface or data change raises the level to requirements. Ask at most 5 questions at a time, and ask the next 5 after the answers arrive; rounds have no limit. Each question decides one thing, and each option states only the result that differs. Put background in one or two chat sentences before the questions, not in them. Keep a question near 30 characters and an option near 15 in ja, or near 12 and 6 words otherwise, not counting its score. Prefix each option with a score from 1 to 5, as in `[5] ...`, where 5 is best. The score weighs safety most, then closeness to the ideal form, then low implementation effort. List options from the highest score. The score is the recommendation, so add no separate recommended label. Delete rewritten `base:` lines, then run `__SDD_RUNTIME__ __SDD_SCRIPT__ stamp --issue <feature>` and `__SDD_RUNTIME__ __SDD_SCRIPT__ check --issue <feature>`.

Implement the fix. Retry a failing test twice, then stop. When verification is locked, re-run `check --stage verify` after document edits that change `verification.md` or locked files. When a merge or rebase of **`__SDD_BASE_BRANCH__`** changed locked file contents only (not a deliberate verify revision), stop and ask the person for `check --stage relock --issue <feature> --reason "<short reason>"` — do not relock yourself.

For an issue created by `/sdd-quick`, L0 can be fixed in place. L1 and above stop and propose `/sdd-req`, `/sdd-design`, and `/sdd-verify`.

Commit L0 once with the proposal type. For L1 and above, commit the documents as `docs`, then commit the implementation with the proposal type. Stage named files only.

## Issue feedback (`feedback.md`)

Append to `__SDD_DOCS_DIR__/issues/<current-branch>/feedback.md` (create with `# Feedback` if missing). One entry per event: `## YYYY-MM-DD sdd-fix — <kind>` then a short summary. For each applied fix, add a line `- Fix: <short description>` in that entry (and kind `applied-fix`). Commit `feedback.md` on the branch when you append.

Record when:

- Each applied fix (with `- Fix:` in the entry): kind `applied-fix`.
- The person reports a problem found during Manual verification: kind `manual-verification`.
- The same `check` diagnostic code appears again on this issue: kind `repeat-check` (include the code and how many times seen).