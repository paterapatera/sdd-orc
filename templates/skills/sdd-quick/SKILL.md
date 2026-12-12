---
name: sdd-quick
description: Plan and implement a small change that does not alter specs, steering, or decisions. Use when the user runs /sdd-quick.
---

# sdd-quick

Docs directory: `__SDD_DOCS_DIR__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`. Do not ask questions. Run setup check first.

Stop before writing anything when any of these is false: `proposal.md` exists, Impact Capabilities, Steering, and Decisions are all `none`, and requirements, research, and design are absent. When implementation is already in progress, resume it instead of replanning.

Read the proposal, code, specs, steering, and decisions. Stop with no file changes when the plan would contradict an existing REQ, IF, DATA, or NFR, add visible behavior, change a contract, change persisted data, change a quality target, change steering, or contradict an Accepted ADR or the ADR rules. A new file changes steering when steering lists files, modules, or code-to-specs mappings it would belong to, so keep the work inside existing files when you can. Also stop when the visible behavior is ambiguous, when the change would exceed a small vertical slice, or when CI or Staging verification is required.

Allowed work is a defect fix back to specified behavior, an internal defect, a refactor with unchanged behavior, a performance improvement inside the current target, a patch or minor dependency update, a test, or a comment. Do not write `requirements.md` or `design.md`. During `/sdd-close`, record lessons and dispositions before `check --stage close --issue <feature>` (see the close skill). Do not open `__SDD_SCRIPT__` unless a check reports something this skill does not explain.

For `Type: fix`, write a regression test that fails before the fix and passes after it. When you add automated tests or a repeatable command, write `verification.md` (same shape as `/sdd-verify`), add the regression test file under `## Locked files`, run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage verify --issue <feature>`, then implement without editing locked verification files. Add `## Manual verification` only when a person must look. Retry a failing test twice, then stop. If implementation discovers a stopping condition, leave the edits uncommitted and report the condition, the switch to `/sdd-req` then `/sdd-design` then `/sdd-verify`, and a revised Impact.

When the work is done, run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage impl --issue <feature>` when `verification-lock.json` exists. After merging or rebasing `__SDD_BASE_BRANCH__`, if locked files changed, do **not** run `check --stage relock` yourself; ask the person to run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage relock --issue <feature> --reason "<short reason>"` when they accept the updated hashes. Commit `proposal.md`, verification files when used, and the implementation together with the proposal type. Stage named paths only. Ask whether to continue with **`/sdd-pr`** to print the pull request title and body. Do not run **`/sdd-pr`** unless the user agrees.

## Issue feedback (`feedback.md`)

Append to `__SDD_DOCS_DIR__/issues/<current-branch>/feedback.md` (create with `# Feedback` if missing). One entry per event: `## YYYY-MM-DD sdd-quick — <kind>` then a short summary. Commit `feedback.md` on the branch when you append. Do not read `knowledge/lessons/`.

Record when:

- You stop mid-implementation because a stopping condition was found: kind `quick-stop`.
- You stop after test retries (two failures): kind `test-stop`.
- The same `check` diagnostic code appears again on this issue: kind `repeat-check` (include the code and count).