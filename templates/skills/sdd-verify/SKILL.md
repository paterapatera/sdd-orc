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

## Lock and commit

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --issue <feature>`, then `check --stage verify --issue <feature>` (writes `verification-lock.json`). Re-run both after every edit until they pass.

Before handing off to `/sdd-impl`, confirm:

- When `design.md` exists, every non-Manual traceability id appears in locked file content, automated tests, or `verification.md`. Without design, cover new requirement ids in locked files or tests.
- Locked files exist on disk before verify stage.
- CI and Staging checks stay in implementation and pull request Post-merge verification, not in locked Local commands here.

Commit `verification.md`, `verification-lock.json`, and every path under `## Locked files` as `docs` (explicit `git add` paths — never `git add -A`). Open `__SDD_SCRIPT__` only for diagnostics this skill does not explain.