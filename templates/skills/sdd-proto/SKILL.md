---
name: sdd-proto
description: Optional disposable customer-facing prototype before requirements. Use when the user runs /sdd-proto to discover and agree on intent with the customer before /sdd-req.
---

# sdd-proto

Docs directory: `__SDD_DOCS_DIR__`. Write bodies in `__SDD_LANG__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`. Prototype assets live in `proto/` under that directory (removed with the issue on `/sdd-close`). Stop when the issue directory is missing.

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope setup` first and stop on failure. Read `proposal.md` (including `- Customer prototype: needed`), steering, and related specs. `/sdd-init` routes here when customer confirmation is needed; do not run this skill when init set `Customer prototype: skip`.

## Disposable prototype

Under `proto/`, build the smallest runnable preview the customer can open or screen-share: single-file HTML or static UI, or a minimal CLI or API mock with fake data. Label it as a **prototype** (banner or `proto/README`). Use realistic domain sample data, quick scenario presets, and optional A/B toggles only for choices still open. State that data is fake and code is **throwaway**—do not copy `proto/` into the product tree or `/sdd-impl`.

## questions.md

In the issue directory, derive questions from these five lenses; omit anything already decided in code, steering, or specs, and omit low-impact guesses. Group under `## Customer decisions` with `- [ ] Qn:` items.

1. Who uses or approves it (roles, visibility).
2. Exceptions and conflicts (failures, duplicates, empty states, concurrency).
3. Scope and limits (volume, formats, Out of Scope).
4. Impact on other work or data (overwrites, notifications, other screens or integrations).
5. Reversibility and operations (undo, audit history).

Each question decides one thing. When showing options in chat, use the same scored `[1]`–`[5]` rules as `/sdd-req` (5 is best). Keep the file in sync as decisions land.

## intent.md

In the issue directory, maintain multi-round customer feedback (paste notes, email, or chat). Structure:

- `## Agreed behaviors and decisions` (include rejected options and Out of Scope).
- `## Open customer questions` (unchecked items from `questions.md`).
- `## Production-only (for /sdd-req)` (auth, persistence, integrations, NFRs, ops—not re-asked to the customer).
- `## Status` with `pending`, `in-review`, or `approved` and the date; set `approved` only with explicit customer sign-off.

Update the prototype when decisions change (remove settled A/B toggles).

## Rounds

Ask the developer for customer feedback after each share. When new answers arrive, update `questions.md`, `intent.md`, and `proto/`. Use `/sdd-fix` only for corrections to these files, not for product code.

## Handoff to `/sdd-req`

When `## Status` is `approved`, tell the user to run `/sdd-req` (it reads `intent.md` in the issue directory). You may commit `intent.md`, `questions.md`, and `proto/` as docs when the user agrees; do not lock `proto/` in verification.

`example-intent.md` next to this file shows the shape. This skill does not run `stamp` or `check --issue`.

## Issue feedback (`feedback.md`)

Follow `issue-feedback.md` in this skills folder. Use kind prefix `sdd-proto`.

Record when:

- Customer feedback conflicts with an earlier agreement: kind `intent-conflict` (what conflicted).
- Prototype could not surface a decision the customer cared about: kind `proto-gap` (what was missing).