---
name: sdd-close
description: Apply the issue delta to permanent docs after pull request approval. Use when the user runs /sdd-close.
---

# sdd-close

Docs directory: `__SDD_DOCS_DIR__`. Bodies stay in `__SDD_LANG__`. Base branch: `__SDD_BASE_BRANCH__`. Issue directory: `__SDD_DOCS_DIR__/issues/<current-branch>/`.

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope setup` first. Only this skill updates permanent specs, decisions, and steering for an issue. **`/sdd-close` and `/sdd-lessons` may read** `__SDD_KNOWLEDGE_DIR__/lessons/` (individual pages and the index). Work skills (req, design, verify, impl, fix, quick, reverse) do not read lesson pages. Implementation reads the current docs plus the issue delta. Open `__SDD_SCRIPT__` only for a report this skill does not explain.

## Normal close

1. Run `__SDD_RUNTIME__ __SDD_SCRIPT__ sync-base`. It fetches `__SDD_BASE_BRANCH__` from the remote and fast-forwards the local base ref without checking out that branch. Stop on failure (offline fetch, local base ahead/diverged from the remote, or the base branch checked out in any worktree).
2. Merge `__SDD_BASE_BRANCH__`. Stop and ask the user to resolve conflicts. If `verification-lock.json` exists and merge changed any **`## Locked files`** path, tell the user to run `check --stage relock --issue <feature> --reason "<short reason>"` and commit before you continue close — do not relock yourself.
3. Run `__SDD_RUNTIME__ __SDD_SCRIPT__ apply --issue <feature>`. The script allocates ids, rewrites links, regenerates indexes, appends logs without issue names, and replaces provisional ids in Git-tracked code outside the docs directory. It writes nothing when check fails.
4. **Lessons — record only (before removing the issue directory).** Read `feedback.md` when present, including every entry with a top-level `- Fix:` line. Read existing `__SDD_KNOWLEDGE_DIR__/lessons/` pages and the index (including `rejected` and `ineffective`). Turn raw notes into durable lesson **records** under `__SDD_KNOWLEDGE_DIR__/lessons/` only (never edit steering here). **Do not change Status** on existing lessons, **do not print `/sdd-init` lines**, and **do not ask adoption questions** — a lead runs **`/sdd-lessons`** on a schedule to adopt, reject, or hold.

   **Search before proposing a new lesson.** Match by title and Policy text against every existing page, including `rejected` and `ineffective`. Reuse or merge into an existing slug instead of creating a duplicate proposal.

   **Never write issue folder names, branch names, or tracker keys into `knowledge/lessons/`** (or any other durable doc). Those names stay in `issues/` only (for example in `feedback.md` dispositions).

   Each lesson page is `lessons/<kebab-slug>.md` with an H1 title and these `##` sections in order: What happened, Why, Policy, Occurrences, Occurrence log, Review closes, Last reviewed, Status, Reason, Target. Status is one of `candidate`, `trial`, `effective`, `ineffective`, `rejected`. Target is one of `steering`, `config-or-code`, `sdd-orc-skill`, `team-process` (`team-process` = a human team operating rule outside steering, config, code, and sdd-orc skills — for example recording spec decisions in the backlog). **Reason** is required exactly when Status is `ineffective` or `rejected`; leave Reason empty for all other statuses.

   **New lessons:** set Status to `candidate`, a provisional **Target** (best guess), and leave **Last reviewed** empty. Prefer **`config-or-code`** over **`steering`** when a test, linter, type, or script can prevent recurrence; reserve **`steering`** for guidance that cannot reasonably live in config or code. Close never updates **Last reviewed** on existing lessons. **Existing lessons:** leave Status, Reason, and Last reviewed unchanged on this skill.

   **Occurrences** counts **events**, not disposition lines: increment **once** per real event, with **one** Occurrence log line. When `/sdd-fix` records the same event as both a summary entry and a separate `- Fix:` entry, use the same `- Lessons: <slug>` on both; do **not** increment twice. **Occurrence log** lists each event as `- YYYY-MM-DD: <short description>` using the **close date** of the issue where it was handled (plain language; no issue or branch names). On every recurrence increment Occurrences by one and append one log line. Occurrences must be **≥** the number of log lines. **Review closes** lists `- YYYY-MM-DD` lines only: add one when **this issue** was related to the lesson (the work touched the area the policy covers), you reviewed that lesson during this close, and **no** new Occurrence log line was added for this issue (the prior policy held). Do not add Review closes to lessons you only read while searching unrelated notes.

   Do **not** create lessons for environment-only luck (for example a port already in use), value-only workarounds that skip the root cause (for example “use port 3001”), or one-off choices unique to this issue (leave those as `candidate` only or skip).

   Merge duplicates: increment Occurrences, append an Occurrence log line (or merge into the same slug’s log on recurrence), refine Why or Policy when needed. Do not propose again a policy that already exists on a lesson marked `rejected` or `ineffective`.

   **Confirmation (once per close).** Ask one short factual question only, for example: “Record these lesson entries?” List each entry: slug, new or updated, one-line summary, and whether an occurrence was added. No status-adoption table. Only after confirmation write lesson pages and disposition lines.

   **Dispositions (required for check).** After confirmation, add to each `feedback.md` entry exactly one line (each top-level `- Fix:` entry needs its own disposition):
   - `- Lessons: <kebab-slug>` when the entry became (or updated) that lesson, or
   - `- Lessons: excluded: <short reason>` when nothing durable was recorded.

   Commit `feedback.md` on the branch when you add dispositions. Write or update lesson pages and regenerate `lessons/index.md` with `__SDD_RUNTIME__ __SDD_SCRIPT__ index`; **stage and commit** those lesson files together with the disposition commit (or include them in the final close commit in step 6 if you have not committed them yet).

   **Repeated-check diagnostic:** when the same checker rule code hits the same file path on **two consecutive** `check` runs for this issue, treat it as a recurrence signal for lessons (same kind of failure as before).

   Lessons that recurred while already `trial` or `effective` are recorded here (log + count only). **`/sdd-lessons`** decides later whether steering already covers the policy and whether status should move to `ineffective` or stay on trial.

5. Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage close --issue <feature>`. Stop and report the cause on failure (`LESSONS_UNPROCESSED` means a missing disposition from step 4). A base mismatch means `/sdd-fix` at L2: delete the stale `base:` line, stamp, and retry.
6. **Before deleting the issue directory**, run `__SDD_RUNTIME__ __SDD_SCRIPT__ fp --issue <feature> --format json` against the current base (after step 2). Print one short line in `__SDD_LANG__` telling the user to paste the following block into the pull request body when the **Function points** section differs from what `/sdd-pr` printed (for example: paste this into the PR body if the Function points section differs). Then print only the current **Function points** section in a fenced `markdown` block, built from that JSON with the same rules as `/sdd-pr` (including the quick-issue one-line case). Do not print the pull request title or narrative body. Delete the issue directory and commit as `docs: <description>` with the description in `__SDD_LANG__`; a tracker key prefix becomes the scope. Stage permanent docs (including all `knowledge/lessons/` pages, `lessons/index.md`, and the final `feedback.md` commit if not already pushed), code whose provisional ids changed, and the issue deletion. Do not use `git add -A`. Push the close commit to the **same** pull request already under review; a human merges. Re-review after close is not required — close only moves the delta into permanent docs, renumbers ids, and deletes the issue directory; CI `check` covers the result. If you ran **`/sdd-fix`** or merged the base during review, you should already have rerun **`/sdd-pr`** and updated the **Function points** section in the pull request body; close still prints the post-merge section here for a final paste if needed.

Stop when any `## Manual verification` item in `verification.md` is unchecked. A docs-only issue skips Post-merge verification and stops while Open Questions remain. Quick issues run the same lessons step; if `lessons/index.md` is missing, run `__SDD_RUNTIME__ __SDD_SCRIPT__ index` or `check --fix` before close (close does not create the index). After close, further changes are a new issue.

After a human merges the pull request, the feature branch is done. Tell the user they may delete it: `git checkout __SDD_BASE_BRANCH__`, then `git branch -d <branch>` locally and `git push <remote> --delete <branch>` when the remote copy is no longer needed.

## Re-close

Use this mode when the issue directory is gone and this branch already has a close commit.

1. Run `__SDD_RUNTIME__ __SDD_SCRIPT__ sync-base`. Stop on failure (same rules as normal close step 1).
2. Merge `__SDD_BASE_BRANCH__`.
3. Resolve permanent-doc conflicts by keeping both requirements and ADRs, ordering `log.md` by date, and keeping either `index.md`. For `knowledge/lessons/`, keep the union of lesson pages, merge Occurrence log and Review closes without duplicate date lines, reconcile Occurrences to match log count, and never delete a lesson. When two versions of the same lesson conflict, **negative evidence wins**: use status precedence `rejected` > `ineffective` > `effective` > `trial` > `candidate` (`rejected` is a human decision; `ineffective` is newer evidence that the policy did not work). Keep the **Reason** from the winning negative version when either side is `rejected` or `ineffective`; otherwise keep the higher-precedence side’s Reason if present. Stop for code conflicts.
4. Do not re-run raw feedback collection (there is no issue directory). Do not duplicate lessons that the first close already wrote.
5. Run `__SDD_RUNTIME__ __SDD_SCRIPT__ renumber --base __SDD_BASE_BRANCH__`. It renumbers only ids this branch added that collide with the base, and it does not change ids already on the base. When it stops for a capability code collision, propose a new code, get confirmation, and rerun with `--code OLD=NEW`.
6. Run `__SDD_RUNTIME__ __SDD_SCRIPT__ index` (or `check --fix`) to refresh indexes including `lessons/index.md`, then `__SDD_RUNTIME__ __SDD_SCRIPT__ check --stage close --allow-missing`, then commit as `docs: <description>` in `__SDD_LANG__`. Plain `check` is read-only for indexes; use `index` or `check --fix` when `INDEX_STALE` or `LESSONS_INDEX` points you there.

This package recommends that pull request CI run `check` as a required status check, and that the base branch be up to date before merge. Those are not requirements, and they are not part of the close output.
