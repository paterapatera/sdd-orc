# Issue feedback (`feedback.md`)

Append-only log on the branch at `__SDD_DOCS_DIR__/issues/<current-branch>/feedback.md`. Create with `# Feedback` when missing.

- One entry per event: `## YYYY-MM-DD <skill> — <kind>` plus a short summary in plain language.
- Commit `feedback.md` on the branch whenever you append (with the related doc commit or immediately after).
- Do not read `__SDD_KNOWLEDGE_DIR__/lessons/` from req, verify, impl, quick, design, or fix skills unless this file says otherwise.
- For `/sdd-fix`, add a top-level `- Fix: <short description>` per applied fix in that entry.
- `/sdd-close` requires `- Lessons: <kebab-slug>` or `- Lessons: excluded: <reason>` on every entry (and on every top-level `- Fix:`) after the person confirms lesson recording — see `/sdd-close` for close-time rules.