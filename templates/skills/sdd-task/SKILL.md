---
name: sdd-task
description: Split the current SDD design into implementation tasks. Use when the user runs /sdd-task.
---

# sdd-task

Docs directory: `__SDD_DOCS_DIR__`. Write task text in `__SDD_LANG__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`. Stop when `design.md` is missing. Do not ask questions.

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope setup` first. Read requirements, design, and steering.

## task.md

Use `# Tasks` and checkbox only the major items. A major item is one vertical slice an agent can finish in one pass, with 2 to 6 minor items, and it can pass its tests alone. Number majors in execution order. Mark independent majors with `(P)`. `Depends on:` may cite only smaller numbers.

Each minor item is implementation or a test at the design's test level, followed by `Requirements: <ids>`. Every traceability id appears on some minor item. A removed id gets a deletion item. Do not add a task for updating permanent docs.

When traceability is `none`, omit `Requirements:` and put "run the full existing test suite" on the last implementation major, before Manual verification.

This example passes `check` with the `/sdd-req` and `/sdd-design` examples. Keep its indentation and labels, and write the text in `__SDD_LANG__`. On `task.md`, `check` verifies `Depends on:`, traceability coverage, minor counts, and that each non-manual minor has `Requirements:` (Manual verification majors stay human-only in `/sdd-impl`). Write `task.md` first, then check. Do not open `__SDD_SCRIPT__` before that check, and afterwards open it only for a report this skill does not explain.

```markdown
# Tasks

- [ ] 1. Issue credit notes (P)
  - 1.1 Add the credit note table and repository
    - Requirements: DATA-CRN-NEW-1
  - 1.2 Issue a credit note and refuse a second one
    - Requirements: REQ-CRN-NEW-1, REQ-CRN-NEW-2
  - 1.3 Unit and integration tests for issuing
    - Requirements: REQ-CRN-NEW-1, REQ-CRN-NEW-2, DATA-CRN-NEW-1
  - 1.4 Write the Staging performance test for issue to display
    - Requirements: NFR-CRN-NEW-1
- [ ] 2. Publish credit notes to accounting
  - Depends on: 1
  - 2.1 Publish the credit note issued event
    - Requirements: IF-CRN-NEW-1
  - 2.2 Write the CI contract test for the event shape
    - Requirements: IF-CRN-NEW-1
- [ ] 3. Show the due date and remove reprinting (P)
  - 3.1 Show the due date on issued invoices, with an integration test
    - Requirements: REQ-INV-1
  - 3.2 Delete the reprint route and its tests
    - Requirements: REQ-INV-2
- [ ] 4. Manual verification
  - Depends on: 2, 3
  - 4.1 Issue a credit note on the screen and check the already credited message on a second try
    - Requirements: REQ-CRN-NEW-1, REQ-CRN-NEW-2
  - 4.2 Open an issued invoice and check the due date
    - Requirements: REQ-INV-1
```

## Verification

| Runs on | Where it is tracked |
|---|---|
| Local | Completion of the major item |
| Human | The final major item, `Manual verification` |
| CI | Pull request section `Post-merge verification` |
| Staging | Pull request section `Post-merge verification` |

Write the CI and Staging test code during implementation, and do not run those suites here. Human checks are only those a person can do before close. A visual check that needs a deployed environment is Staging.

## Mechanical verification (`verification.md`)

Before `/sdd-impl`, fix what will **mechanically** prove the change (commands and automated tests), not only task checkboxes or narrative review.

Create `verification.md` in this issue directory with `# Mechanical verification`, a `## Commands` list (shell commands that must exit 0 before implementation is done — usually include `testCommand` from `sdd.config.json` when set), and a `## Locked files` list of repository-relative paths. Each locked file must **already exist** when you lock (write failing acceptance or regression tests here, before production code catches up). `/sdd-impl` must not edit `verification.md`, `verification-lock.json`, or locked file contents to make checks pass. If a locked test is wrong or requirements changed, stop and ask a person to update verification via `/sdd-task` first.

```markdown
# Mechanical verification

## Commands

- npm test

## Locked files

- test/billing/invoice_issue.test.js
```

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --issue <feature>`, then `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage task --issue <feature>`. The task-stage check writes `verification-lock.json` (content hashes). Commit `task.md` and `verification.md` together; commit `verification-lock.json` in the same docs commit or immediately after the lock step succeeds.

## Review

Before Finish or handing off to `/sdd-impl`, reread `task.md` against this list yourself. Fix each failure. Human Manual verification and the person's `manual ok` commit stay required; do not auto-check those steps.

- Each major has 2 to 6 minor items and can pass its tests alone.
- Every traceability id appears on a minor `Requirements:` line; Manual verification is the last major when used.
- Each non-manual minor cites at least one requirement id; manual-only screen checks live under Manual verification.
- CI and Staging tests appear as minor items but are not run during `/sdd-task`.
- Task granularity matches the design test levels (automated vs Manual/Human).

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --issue <feature>`, then `check --stage task` when `verification.md` exists, then commit only this issue directory (including `verification-lock.json` when used) as `docs`.
