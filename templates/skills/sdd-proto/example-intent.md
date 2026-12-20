# Customer intent (prototype)

Prototype: `proto/` (disposable; not production code)

## Agreed behaviors and decisions

- Clerks with role `billing-clerk` can start a credit note from the return detail screen.
- Rejected: managers approving each credit note (Out of Scope for this issue).
- Duplicate return submission shows the existing credit note id; no second record.

## Open customer questions

- [ ] Q3: Maximum returns processed in one bulk upload (100 vs 500 vs no limit).

## Production-only (for /sdd-req)

- Persist credit notes in the billing database with idempotency on return id.
- Notify accounting via existing invoice webhook (payload shape TBD in req).
- Audit log entries for create and cancel.

## Status

approved — 2026-03-01 (customer email: "looks good for pilot")