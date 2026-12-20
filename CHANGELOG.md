# Changelog

## 1.5.0

- **Optional `/sdd-proto`:** customer prototype phase before `/sdd-req`; `intent.md` and `questions.md` in the issue folder (removed on `/sdd-close`); optional `docs/issues/<name>/proto/` for standalone previews; `/sdd-init` sets `- Customer prototype: needed|skip` and routes to `/sdd-proto` or `/sdd-req`.
- **In-app prototype + `PROTO-TEMP`:** grow UI on the issue branch in the real app with `PROTO-TEMP` markers; `check` allows them through verify and fails `PROTO_TEMP_REMAINING` at `check --stage impl`, default `check` after verify (including `/sdd-pr`), and `check --stage close`. Scans exclude `docs/`, skill scripts, lockfiles, and binaries.
- **Skills:** `/sdd-req` reads approved `intent.md` without re-asking settled customer decisions. **`status` / `next`:** proposal stage with `Customer prototype: needed` or in-progress proto files points to `/sdd-proto` until `intent.md` is approved. `/sdd-verify`, `/sdd-impl` handoff notes for proto UI.
- **Docs:** README EN/JA flow and skill list updated.

## 1.4.0

- **CI base ref:** `resolveBaseRev` falls back to `origin/<baseBranch>`; unresolved base emits `BASE_REF_UNRESOLVED` during `staticRules` and verification-lock rewrite checks instead of silently skipping. README CI examples use `fetch-depth: 0`.
- **`Enforced-by:`:** `npm run` / `bun run` script names are validated against `package.json` when present; tests and README/skills docs added.
- **`staticRules`:** invalid regex and reasonless `allow` entries emit `STATIC_CONFIG`; `sdd.config.json` is excluded from scanning; optional per-rule `hint` on `STATIC_FORBIDDEN`.
- **Docs:** configuration table for `requireVerification`, `commandTimeoutMs`, `traceabilityPattern`, `traceabilityAssertionPattern`, `skillsDir`, and `docsDir`; README JA aligned with EN on scenario IDs, `staticRules.allow`, and `VERIF_LOCK_REWRITTEN` (note).
- **`check --stage relock`:** after merge or rebase, a person can refresh `verification-lock.json` with `check --stage relock --issue <feature> --reason "<why>"`. The command validates `verification.md`, updates content hashes, appends a `relocks` history entry, and does not relax `check --stage impl` tamper detection until relock succeeds. Older locks without `relocks` remain valid.
- **Git flow docs:** merge-base conflict steps, post-merge branch deletion, and human-only relock during review/close (skills and README EN/JA).
- **Skills:** streamline `/sdd-verify` and `/sdd-impl`; `/sdd-task` remains removed (verify replaced task). Fix stale mandatory `/sdd-design` wording in `/sdd-quick` and `/sdd-fix` (optional since 1.2.8).
- **CLI:** `check`, `status`, and `next` accept `--base <ref>` for issue auto-detection and feature-branch handling; `next` forwards `--base` into the suggested checker command. (`sync-base`, `fp`, `renumber` unchanged.)
- **`staticRules` (opt-in):** `check --stage impl` scans added lines since the base branch for forbidden substrings or regexes (`STATIC_FORBIDDEN`) with optional `allow` exceptions.
- **Traceability:** requirement ids must appear on test definition lines when locked test files exist; comment-only references and assertion-less shells emit `TRACEABILITY_COMMENT_ONLY` / `TRACEABILITY_EMPTY_TEST` (notes by default, errors with `traceabilityStrictErrors`). Optional scenario ids `REQ-*#S*` use the same path (`TRACEABILITY_SCENARIO`).
- **Verification lock:** `check --stage impl --base <ref>` warns on `VERIF_LOCK_REWRITTEN` when the lock or locked paths change after lock in the same branch; `check --stage verify --record-red` stores `redEvidence` in `verification-lock.json`.
- **`next` command:** one-line phase, skill, and checker command from `status`.
- **Knowledge:** optional `- Enforced-by:` on ADRs and lessons; `check --scope knowledge` validates targets for `config-or-code` lessons at Status `trial` or `effective`.
- **Skills / docs:** shared `issue-feedback.md`, optional single commit for req+verify, README updates, skill size regression test.

## 1.3.2

- **Follow-up fixes:** tilde fence info strings (`~~~js`), `update` without `skillsDir`, `status --issue` validation, `index` / `check --fix` always materialize `lessons/index.md`, lessons index link parsing and `firstSentence` boundaries.
- **CLI hardening:** validate flag values in `sdd.mjs` and `sdd-orc` CLI, symlink-safe `sdd.mjs` entry, read-only `check` by default (`--fix` or `index` writes stale indexes), `commandTimeoutMs` for verification and `testCommand`, and safer `--issue` / locked-file path handling.
- **Verification:** skip duplicate `testCommand` entries, do not run commands when `VERIF_*` lock errors exist, broaden CI-bypass detection, manual-only `verification.md`, no lock file on guard errors, tighter missing-dependency hints, and `TRACEABILITY_TEST` only in real test files.
- **Lessons / YAML:** calendar date checks, `splitFrontmatter` for lesson pages, richer `firstSentence`, and escaped link titles in `lessons/index.md`.
- **Docs:** CI trust-boundary notes for `check --stage impl` in README EN/JA.

## 1.3.1

- **`update`:** remove only obsolete `sdd-orc` skills (`OBSOLETE_SKILLS` and `sdd-*` directories not in the current template set). Unrelated user skill directories under `skills/` are left untouched.
- **`status` / `check`:** quick-issue detection requires Impact Capabilities, Steering, and Decisions all `none`, so normal proposal-only issues guide to `/sdd-req` and docs-only reverse issues still reach `/sdd-reverse`.
- **Verification commands:** `spawnSync` uses a 50MB `maxBuffer` so verbose exit-0 test output no longer fails with `ENOBUFS`; diagnostics report spawn `error` / `signal` and truncate huge command output.
- **`sdd-verify` skill:** commit instructions include locked test files outside the issue directory (explicit paths, not `git add -A`).
- **`sync-base`:** missing `sdd.config.json` returns `SETUP_CONFIG_MISSING` instead of throwing.
- **Delta / feedback parsing:** `#` and `##` lines inside fenced code blocks are ignored when splitting sections.

## 1.3.0

- **`apply` + verification lock:** `apply` refuses to run when verification lock integrity fails (tampered locked files, missing lock, and similar). When the lock is valid and `apply` rewrites provisional requirement IDs inside locked files, `verification-lock.json` content hashes for those rewritten files are refreshed so `check --stage close` no longer fails with `VERIF_LOCK_TAMPERED` for expected ID renumbering.
- **Missing tools:** `VERIF_COMMAND_FAIL` adds guidance when a command fails because a binary or package is missing; `check --stage verify` may note when a command’s leading executable is not on `PATH` or in `node_modules/.bin`.
- **CI bypass guards:** `verification.md` commands that use `|| exit 0`, `|| true`, or common CI/staging env gates emit `VERIF_COMMAND_CI_GUARD`. Empty mechanical verification no longer reports duplicate `VERIF_EMPTY` on verify stage.
- **Traceability without design:** on normal issues with `requirements.md` but no `design.md`, `check --stage impl` requires each newly added `REQ-*` id to appear in automated tests, locked files, or `verification.md`.
- **Manual verification lock:** `## Manual verification` item text (not checkbox state) is included in the verification definition digest so deleting or rewriting manual steps after lock triggers `VERIF_LOCK_DEFINITION`; checking items off still passes.

## 1.2.9

- README / README.ja: remove stale 「タスク」 wording; align EN/JA on verification lock, `TRACEABILITY_TEST` when `design.md` is present, and manual verification in `verification.md`.

## 1.2.8

- **Optional `/sdd-design`:** the default feature path is **req → verify → impl** (`design.md` is optional). Use `/sdd-design` between `/sdd-req` and `/sdd-verify` for hard-to-reverse or high-risk work (database schema, auth, external integrations, cross-cutting architecture). When `design.md` is present, traceability and design checks are unchanged.
- **`status`, `check`, `apply`, `fp`, `close`:** no longer require `design.md` on normal issues; `sdd-verify` and verification lock drive mechanical checks without design.
- README / README.ja and skills updated for the default three-stage flow and optional design.

## 1.2.7

- **Remove `/sdd-task` and `task.md`:** the workflow is **req → design → verify → impl**. New **`/sdd-verify`** skill writes `verification.md`, optional `## Manual verification`, and `check --stage verify` locks mechanical verification (replaces `check --stage task`). `update` and `migrate` remove obsolete `sdd-task` installs.
- **`/sdd-fix`:** record `- Fix:` items in `feedback.md` only; close lessons read Fix dispositions from feedback.
- **Traceability:** `TRACEABILITY_TEST` checks requirement ids against automated tests, locked files, and `verification.md` (no task minors).
- README / README.ja: updated flow diagrams and skill list.

## 1.2.6

- **Mechanical verification lock:** optional `verification.md` and `check --stage task` write `verification-lock.json` before implementation. `check --stage impl` detects changes to locked files or definitions, runs locked commands, and keeps optional `testCommand` behavior when no lock exists.
- **`/sdd-task`**, **`/sdd-impl`**, **`/sdd-quick`:** document fixing failing tests and commands before impl; implementation must not edit locked verification files without human approval via `/sdd-task`.
- README / README.ja: junior-friendly explanation of the lock flow.

## 1.2.5

- **`/sdd-lessons` and `/sdd-close`:** document that lesson **Target** selection and adoption should prefer **`config-or-code`** (tests, linters, types, scripts, CI) over **`steering`** prose whenever the rule can be enforced mechanically; reserve **`steering`** for guidance that cannot reasonably live in config or code. On **D** recurrence for a **`steering`** lesson, consider moving to **`config-or-code`** instead of adding more steering text.
- README / README.ja: one sentence in the lessons **Target** section on preferring mechanical prevention over **`steering`**.

## 1.2.4

- README / README.ja: junior-friendly clarifications (delta, EI/EO/EQ, lesson statuses and A–D groups, Occurrence log / Review closes / Last reviewed, scored choices, Resync, re-close, renumber code collision).
- Add lesson **Target** `team-process` for human team operating rules outside steering, config, code, and sdd-orc (for example recording spec-related decisions in the backlog). `check` validates the new target.
- **`/sdd-lessons`:** on adopt for `team-process`, print a short team-rule proposal for the lead to agree in the team's usual place; do not print `/sdd-init` or edit steering. Document all four targets in the skill and README / README.ja.
- **`/sdd-close`:** document `team-process` in the Target list.

## 1.2.3

- **`/sdd-pr`:** new skill runs `sync-base`, then prints pull request title and body (including the **Function points** section from `fp --format json`) after implementation, while the issue directory still exists. Does not push, open a PR, or modify files. Rerun after `/sdd-fix` or a base merge during review.
- **`/sdd-close`:** no longer prints pull request title or narrative body. Before deleting the issue directory, runs `fp --format json` against the post-merge base and prints the current **Function points** section for the user to paste when it differs from `/sdd-pr`.
- **`fp`:** optional `--base <ref>` counts against a given base ref.
- README / README.ja document the flow: implement → `/sdd-pr` → open PR → review → `/sdd-fix` → `/sdd-close` → push close commit to the same PR → human merge.
- **`/sdd-impl`** and **`/sdd-quick`** ask whether to run **`/sdd-pr`** after implementation; they do not invoke it automatically.

## 1.2.2

- **`/sdd-close`:** drop the one-line custom-metric disclaimer from the printed pull request **Function points** section (README still describes NESMA estimated weights and that the count is not IFPUG/NESMA-certified).

## 1.2.1

- Add **`sync-base`** on the bundled checker: before close merges the base branch, fetch from the remote and fast-forward the **local** `baseBranch` ref (default `main`) without checking it out. Uses an explicit remote-tracking refspec; updates local base via `git fetch .` so git refuses when the base is checked out in any worktree. Stops when fetch fails or when local base is ahead/diverged from the remote; uses the sole remote when there is only one (even if it is not named `origin`); stops and lists remotes when several exist and upstream is unset; skips with a note when no remote exists.
- **`/sdd-close`** (normal and re-close) runs `sync-base` before merging the base branch so `renumber`, `apply`, and `fp` see an up-to-date local base.
- README / README.ja document why close syncs base first and update **known limits** case (1): missing or stale local base is handled on `/sdd-close`; manual `fp` without a local base can still show 0 FP lines.

## 1.2.0

- Add **`fp`** command on the bundled checker: mechanical **custom function point (FP)** count per issue from the requirements delta (NESMA estimated weights). Output goes to **stdout** only (text or `--format json`); nothing is written into `requirements.md`.
- Count **elementary processes** (grouped by `- Process:` on issue delta `REQ-*`): **EI** 4, **EO** 5, **EQ** 4 each distinct process; **Process: none** and unknown legacy REMOVED processes **0**. DATA **7**, IF Consumed **5**, IF Provided **4**, NFR and steering **0**. **`check`** requires `Process` on ADDED/MODIFIED `REQ-*`; permanent specs without `Process` stay valid. **Upgrading:** add `- Process:` to ADDED/MODIFIED REQs in any in-progress issue before re-running `check`.
- Fix **`fp`** process buckets: base lookup uses **`git show` only** (not the working tree after apply); MODIFIED when the issue has MODIFIED/REMOVED REQs or the name exists on the base branch.
- Document the metric in README and README.ja (junior-friendly; Japanese in です/ます style).
- **`/sdd-close`** runs `fp --format json` before removing the issue directory and adds a short function-points section to the printed pull request body (quick issues: one line that FP is not counted).
- Fix **`fp`** counting: provisional `-NEW-` ids, **REMOVED** IF direction from base-branch `interfaces.md` (stable after apply), dedupe duplicate rows and one id per file (REMOVED>MODIFIED>ADDED); report **IF unset** when Direction is missing.
- README / README.ja document **known limits** when REMOVED `IF-*` lookup fails (each appears as **IF unset (0 FP)** in output).
- Pull request **Function points** section from `/sdd-close` adds an **NFR** line with ADDED/MODIFIED/REMOVED item counts (0 FP) when the issue delta includes NFR items.

## 1.1.0

- Split lesson **recording** from **adoption**: `/sdd-close` only records occurrences, review closes, and new `candidate` lessons; it does not change lesson status or print `/sdd-init`.
- Add bundled skill **`/sdd-lessons`** for leads to adopt, reject, hold, or promote lessons and to print `/sdd-init` follow-ups when steering or config changes are needed.
- Add **`check --scope knowledge`** to validate the knowledge tree (including lessons) on branches without an issue directory; `/sdd-lessons` uses it after edits.
- Lesson pages may include **`## Last reviewed`** (`YYYY-MM-DD` or empty). `/sdd-lessons` sets it when the lead decides; group B is Occurrence log lines after that date. Older pages without the section still pass `check`.
- **`/sdd-lessons`** uses fixed group headings, a numbered review table, and one-line batch replies from the lead.
- `feedback.md` に `##` 見出しが複数ある場合、各エントリの `- Lessons:` 行を close 検査が正しく読めるように `parseFeedbackEntries` を修正しました（最後のエントリだけが処理され、`LESSONS_UNPROCESSED` になる不具合を直します）。
- リポジトリ向けに [CONTRIBUTING.md](CONTRIBUTING.md)（評価・テスト方針）と [AGENTS.md](AGENTS.md) を追加しました（npm パッケージには同梱しません）。
- `/sdd-close` の手順を並べ替え、教訓の記録と `- Lessons:` 記入のあとに `check --stage close` を実行するようにスキル本文を修正しました。
- close 検査では **トップレベル** の `N. Fix:` だけに `- Lessons:` を要求し、ネストした `N.M. Fix:` には要求しないようにしました（`parseFixItems` を合わせて修正）。
- `docs/knowledge/index.md` の Lessons 説明が init と check で英語に揃うようにしました。
- `/sdd-lessons` で各教訓を **1 つのグループだけ** に割り当てるルールを修正しました（A 未判断候補、B 保留・却下後の再発、C trial→effective ※ログ以降の Review closes が 3 件以上かつ Last reviewed **より後の日付**の close が 1 件以上（同日は不可）、D 再発した trial/effective。C と D が両方当てはまるときは D のみ）。

## 1.0.0

- Add project knowledge wiki under `knowledge/lessons/` with issue `feedback.md` capture and `/sdd-close` lesson promotion workflow.
- Extend `check` and `index` for lessons validation and index generation; plain `check` still auto-regenerates `lessons/index.md` when needed and may print an informational note.
- `check --stage close` requires a `- Lessons:` disposition on every `feedback.md` entry and `Fix:` task item (`LESSONS_UNPROCESSED` until approved and recorded).
- Stricter lesson page rules for Occurrences, Occurrence log, Review closes, and Reason; lesson pages must not contain issue or branch names (use dated log lines instead).
- `init`, `update`, and `migrate` create a lessons index when missing.
