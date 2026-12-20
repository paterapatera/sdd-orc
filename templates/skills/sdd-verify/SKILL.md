---
name: sdd-verify
description: Lock mechanical verification before implementation. Use when the user runs /sdd-verify.
---

# sdd-verify

Docs directory: `__SDD_DOCS_DIR__`. Write verification text in `__SDD_LANG__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`. Stop when `requirements.md` is missing on a normal issue. Do not ask questions.

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope setup` first. Read requirements, `design.md` when present, and steering. Skip this skill for `/sdd-quick` issues that only need a small locked regression test (write `verification.md` inside `/sdd-quick` instead). When `PROTO-TEMP` prototype UI exists on the branch, write tests strictly from `requirements.md`, not from prototype behavior.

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

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --issue <feature>`, then `check --stage verify --issue <feature>` (writes `verification-lock.json`). Re-run both after every edit until they pass. You may commit together with `/sdd-req` when requirements are in the same commit; still run `check --stage verify` before implementation.

Before handing off to `/sdd-impl`, confirm:

- When `design.md` exists, every non-Manual traceability id appears on an automated **test definition line** inside locked test files (not only in comments). Without design, cover new requirement ids the same way in locked files or tests. Optional scenario ids such as `REQ-INV-1#S1` follow the same rule when written in requirements.
- Optional red-first evidence: `check --stage verify --record-red` runs Commands once and stores failing exit codes in `verification-lock.json` as `redEvidence` when tests are expected to fail before `/sdd-impl`.
- Locked files exist on disk before `check --stage verify`.
- CI and Staging checks belong in implementation and pull request Post-merge verification, not in locked Local commands here.

Commit `verification.md`, `verification-lock.json`, and every path under `## Locked files` as `docs` (explicit `git add` paths — never `git add -A`). Open `__SDD_SCRIPT__` only for diagnostics this skill does not explain.