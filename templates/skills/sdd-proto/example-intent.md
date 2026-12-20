# Customer intent (prototype)

Prototype: `proto/` (disposable; not production code)

## Agreed behaviors and decisions

- Clerks with role `billing-clerk` can start a credit note from the return detail screen.
- Rejected: managers approving each credit note (Out of Scope for this issue).
- Duplicate return submission shows the existing credit note id; no second record.
- Bulk upload accepts at most 500 returns per file.

## Open customer questions

- none

## Production-only (for /sdd-req)

- Persist credit notes in the billing database with idempotency on return id.
- Notify accounting via existing invoice webhook (payload shape TBD in req).

## Status

approved — 2026-03-01 (customer email: "looks good for pilot")