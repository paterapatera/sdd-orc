---
name: sdd-verify
description: Lock mechanical verification before implementation. Use when the user runs /sdd-verify.
---

# sdd-verify

Docs directory: `__SDD_DOCS_DIR__`. Write verification text in `__SDD_LANG__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`. Stop when `requirements.md` is missing on a normal issue. Do not ask questions.

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope setup` first. Read requirements, `design.md` when present, and steering. Skip this skill for `/sdd-quick` issues that only need a small locked regression test (write `verification.md` inside `/sdd-quick` instead).

## verification.md

Create or update `verification.md` with `# Mechanical verification`, `## Commands` (shell commands that must exit 0 before implementation — usually include `testCommand` from `sdd.config.json` when set), and `## Locked files` (repository-relative paths). Each locked file must **already exist** when you lock (write failing acceptance or regression tests before production code catches up). `/sdd-impl` must not edit `verification.md`, `verification-lock.json`, or locked file contents to make checks pass. If a locked test is wrong or requirements changed, stop and ask a person to revise verification here first.

When a person must look before close, add `## Manual verification` with checkbox items (`- [ ] …`). The person's `manual ok` commit checks them; `check` reports unchecked items at impl and close.

```markdown
# Mechanical verification

## Commands

- npm test

## Locked files

- test/billing/invoice_issue.test.js

## Manual verification

- [ ] Issue an invoice on screen and confirm the number
```

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --issue <feature>`, then `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage verify --issue <feature>`. The verify-stage check writes `verification-lock.json` (content hashes). You may commit together with `/sdd-req` when requirements are in the same commit; still run `check --stage verify` before implementation. Commit `verification.md`, `verification-lock.json`, and every path listed under `## Locked files` (stage each path explicitly — never `git add -A` or `git add .`) together as `docs`. Do not open `__SDD_SCRIPT__` before the first check, and afterwards open it only for a report this skill does not explain.

## Review

Before handing off to `/sdd-impl`, reread `verification.md` against this list yourself. Fix each failure. Human Manual verification and the person's `manual ok` commit stay required; do not auto-check those steps.

- When `design.md` exists, every non-Manual traceability id appears on an automated **test definition line** inside locked test files (not only in comments). Without design, cover new requirement ids the same way in locked files or tests. Optional scenario ids such as `REQ-INV-1#S1` follow the same rule when written in requirements.
- Optional red-first evidence: `check --stage verify --record-red` runs Commands once and stores failing exit codes in `verification-lock.json` as `redEvidence` when tests are expected to fail before `/sdd-impl`.
- Locked files exist on disk before `check --stage verify`.
- CI and Staging checks belong in implementation and pull request Post-merge verification, not in locked Local commands here.

Run `check --issue <feature>` and `check --stage verify` after every edit, then commit the issue directory's `verification.md` and `verification-lock.json` plus any locked test files you created or updated outside that directory (explicit `git add` paths only).