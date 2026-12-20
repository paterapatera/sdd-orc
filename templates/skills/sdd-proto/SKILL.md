---
name: sdd-proto
description: Optional disposable customer-facing prototype before requirements. Use when the user runs /sdd-proto to discover and agree on intent with the customer before /sdd-req.
---

# sdd-proto

Docs directory: `__SDD_DOCS_DIR__`. Write bodies in `__SDD_LANG__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`. Stop when the issue directory is missing.

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope setup` first and stop on failure. Read `proposal.md` (including English `- Customer prototype: needed`), steering, and related specs. `/sdd-init` routes here when customer confirmation is needed; do not run this skill when init set `Customer prototype: skip`.

## Prototype UI (preferred)

Grow the preview **in the real app on this branch** so layout, components, styles, fonts, and error screens match production. Mark temporary pieces with **`PROTO-TEMP`** (`//`, `/* */`, `<!-- -->`, `#` forms): fake data, mock APIs, A/B toggles, and a **scenario switcher bar** (normal / empty / validation / conflict / auth / server error). Keep permissions, limits, persistence, and webhooks out of proto—`/sdd-verify` must test `requirements.md`, not prototype behavior, and tests should fail before `/sdd-impl`. `check` allows `PROTO-TEMP` through verify; `/sdd-impl` requires zero markers in app code.

If there is no app UI yet, use throwaway `proto/` under the issue directory (`proto/README`; removed on `/sdd-close`).

## questions.md

In the issue directory, derive questions from five lenses; omit decided or low-impact items. Lenses 1, 3, and 5 (roles, business limits/formats, undo/audit) are customer decisions—settle them here, not in `/sdd-req`. Group under `## Customer decisions` with `- [ ] Qn:` items.

1. Who uses or approves it (roles, visibility).
2. Exceptions and conflicts (failures, duplicates, empty states, concurrency).
3. Scope and limits (volume, formats, Out of Scope).
4. Impact on other work or data (overwrites, notifications, other screens or integrations).
5. Reversibility and operations (undo, audit history).

Each question decides one thing. When showing options in chat, use the same scored `[1]`–`[5]` rules as `/sdd-req` (5 is best). Keep the file in sync as decisions land.

## intent.md

In the issue directory, maintain multi-round customer feedback (paste notes, email, or chat). Keep English section headings (`## Status`, `## Production-only (for /sdd-req)`, and the others below) so `status` and `next` can read them regardless of body language. Structure:

- `## Agreed behaviors and decisions` (include rejected options and Out of Scope).
- `## Open customer questions` (unchecked items from `questions.md`, or `- none` when empty).
- `## Production-only (for /sdd-req)`—internal technical or operational items the customer does not decide: persistence and idempotency design, wiring to existing webhooks or APIs, NFR targets, ops runbooks. Do not list roles, business limits, or audit/undo policy here; those belong in customer decisions above.
- `## Status` with `pending`, `in-review`, or `approved` and the date; set `approved` only when every customer question is resolved and the customer signs off explicitly.

Update the prototype when decisions change (remove settled A/B toggles and unused scenario presets).

## Rounds

Ask the developer for customer feedback after each share. When new answers arrive, update `questions.md`, `intent.md`, and the prototype directly in this skill—do not use `/sdd-fix` (it stops before `requirements.md` exists).

## Handoff to `/sdd-req`

When `## Status` is `approved`, tell the user to run `/sdd-req` (it reads `intent.md` in the issue directory). You may commit `intent.md`, `questions.md`, in-app proto changes, and optional `proto/` as docs when the user agrees; do not lock proto paths in verification.

`example-intent.md` next to this file shows the shape. This skill does not run `stamp` or `check --issue`.

## Issue feedback (`feedback.md`)

Follow `issue-feedback.md` in this skills folder. Use kind prefix `sdd-proto`.

Record when:

- Customer feedback conflicts with an earlier agreement: kind `intent-conflict` (what conflicted).
- Prototype could not surface a decision the customer cared about: kind `proto-gap` (what was missing).