# sdd-orc

[日本語](README.ja.md)

**sdd-orc** installs agent skills and one checker script so you can run [Specification-Driven Development (SDD)](https://github.com/paterapatera/sdd-orc) in Cursor, Codex, or Claude Code. You invoke skills such as `/sdd-init` and `/sdd-req` in chat; the agent writes Markdown and runs the checker through those skills. Package: `@paterapatera/sdd-orc` 1.4.0. Node.js 18 or later.

Registering tracker issues, opening pull requests, and writing `Closes #1` belong to a separate tracker skill. This package does not talk to a tracker.

## Folders you work with

Default docs root is `docs` (override with `npx @paterapatera/sdd-orc init --docs-dir <path>`).

| Path | Meaning |
|---|---|
| `docs/knowledge/` | Specs, ADRs, and steering that stay on the main branch |
| `docs/knowledge/lessons/` | What went wrong before and which policy prevents a repeat (kept forever; status lives here) |
| `docs/issues/<name>/` | Draft for one change while you are on Git branch `<name>`; removed when you close |

```text
docs/
  knowledge/          ← permanent specs, decision/, steering/, lessons/
  issues/<name>/      ← change summary, requirements, optional design, verification, feedback (while on branch <name>)
```

Skill text is **English**. Branch name must match the issue folder name (for example branch and folder `invoice-fix`, or `PROJ-12-invoice-fix` with a tracker prefix).

## Install

```sh
npx @paterapatera/sdd-orc init
```

**After installing:** In **agent chat**, run `/sdd-steering` first. It creates the steering documents under `docs/knowledge/steering/` (the install command does not). If the repository already has application code, the skill also reads the code and updates steering to match; on a new project it creates the initial steering set. Then start each change with `/sdd-init` on the base branch.

| Flag | Default |
|---|---|
| `--docs-dir` | `docs` |
| `--lang` | `en` |
| `--runtime` | `node` |
| `--base-branch` | `main` |
| `--skills-dir` | `.agents` (repeat per agent) |

Example:

```sh
npx @paterapatera/sdd-orc init --lang ja --runtime bun --skills-dir .agents --skills-dir .claude
```

This writes `sdd.config.json`, copies skills to each `<skills-dir>/skills/`, and installs the checker at the first skills dir only (for example `.agents/skills/sdd-scripts/sdd.mjs`). Commit `<skills-dir>` so CI can run `check` offline.

`npx @paterapatera/sdd-orc init` creates `docs/knowledge/` skeleton files. It does not create `steering/` (see **After installing** above). If unrelated Markdown already lives under the docs dir, the command stops; pick another `--docs-dir`. After install, different settings require `--force`.

## Update

```sh
npx @paterapatera/sdd-orc update
npx @paterapatera/sdd-orc migrate
```

`update` refreshes skills and the script; it does not edit `knowledge/`. In this guide, **delta** means the **ADDED**, **MODIFIED**, and **REMOVED** sections in the issue folder under `docs/issues/<name>/` (for example in `requirements.md`). **Upgrading to 1.2.0:** add `- Process:` lines to every **ADDED** and **MODIFIED** `REQ-*` in open issue deltas before `check` passes again. `migrate` is for future format changes; format version 1 has nothing to convert.

## Script and status

Skills run the bundled checker (`check`, `stamp`, `apply`, `renumber`, `index`, `status`, `next`, `fp`, `sync-base`, and related steps) during each phase. You do not need to run those commands yourself in normal work.

To see the current phase and the next skill for your branch, run:

```sh
node .agents/skills/sdd-scripts/sdd.mjs status
```

For one line with the **next checker command**, use `next` (same `--issue` / branch rules as `status`):

```sh
node .agents/skills/sdd-scripts/sdd.mjs next
```

Add `--issue <name>` or `--all` when you want a specific issue or every open issue. On a branch that is not your configured base, pass `--base <ref>` to treat that ref as the base for this run (same flag on `check` when auto-detecting the issue from the branch name). `sync-base`, `fp`, and `renumber` already accept `--base` to override `sdd.config.json` `baseBranch` for that invocation.

If `/sdd-impl` should run your test suite automatically, set optional `testCommand` in `sdd.config.json`.

Optional checks and paths in `sdd.config.json`:

| Key | Default | Purpose |
|---|---|---|
| `docsDir` | `docs` | Root for specs, issues, and knowledge |
| `skillsDir` | `[".agents"]` | Agent skill install directories (first entry holds the checker script) |
| `baseBranch` | `main` | Default git base for diffs, `fp`, `sync-base`, and lock rewrite checks |
| `testCommand` | (unset) | Shell command `check --stage impl` runs after locked verification |
| `requireVerification` | `true` | When `false`, skips verification-lock requirements on implementation |
| `commandTimeoutMs` | `300000` | Timeout for `testCommand` and locked verification shell commands |
| `traceabilityPattern` | built-in | Extra regex strings for test definition lines in traceability checks |
| `traceabilityAssertionPattern` | built-in | Extra substrings that count as assertions in empty-test detection |
| `staticRules` | (unset) | On `check --stage impl`, scan **added lines** since the base for forbidden patterns (`STATIC_FORBIDDEN`). Optional per-rule `hint` text is appended to the diagnostic. Invalid regexes and `allow` rows without a non-empty `reason` emit `STATIC_CONFIG`. The config file itself is never scanned. |
| `traceabilityStrictErrors` | `false` | When `true`, comment-only requirement references and empty test shells are errors (`TRACEABILITY_COMMENT_ONLY`, `TRACEABILITY_EMPTY_TEST`) |

`staticRules.allow` uses `{ "pattern": "...", "file": "optional/path", "reason": "why exempt" }` for exemptions (`reason` required).

On ADRs and lesson pages, optional `- Enforced-by: <path-or-command>` ties a policy to automation. `check --scope knowledge` validates paths (repository-relative, must exist) and commands (`npm run <script>` and `bun run <script>` must exist in `package.json` `scripts` when `package.json` is present; `npm test` counts as the `test` script). Emits `KNOWLEDGE_ENFORCED` when a target is missing.

### Mechanical verification lock

Before implementation, you can **lock** mechanical checks so the implementation agent cannot weaken tests to pass:

1. **`/sdd-verify`** writes `docs/issues/<name>/verification.md` (`# Mechanical verification`, `## Commands`, `## Locked files`, optional `## Manual verification`). Each locked path must already exist (typically **failing** acceptance or regression tests).
2. Run `check --stage verify` — it writes `verification-lock.json` (content hashes). Optional `check --stage verify --record-red` runs Commands once and stores failing exit codes in `redEvidence` when you lock before tests are green.
3. **`/sdd-impl`** treats `verification.md`, `verification-lock.json`, and locked files as read-only. `check --stage impl` re-hashes locked files, runs locked commands and `testCommand` (when set, skipping commands already listed in `verification.md`), checks requirement ids on **test definition lines** (`it(`, `test(`, `def test_`, and similar) in locked automated test files when listed (from `design.md` traceability when design exists, otherwise from new requirements in `requirements.md`), warns on optional scenario ids such as `REQ-INV-1#S1`, and reports unchecked manual verification items. With `--base <ref>`, it warns when `verification-lock.json` was rewritten multiple times or locked paths changed after the last lock commit (`VERIF_LOCK_REWRITTEN`, note).

You may commit requirements and verification together when both are ready; still run `check --stage verify` before implementation starts.

**CI safety:** `check --stage impl` runs shell commands from `verification.md` and `testCommand`. `verification-lock.json` is stored in the same pull request, so do not run `--stage impl` on untrusted fork pull requests or inside `pull_request_target` workflows that execute the fork’s code with your secrets.

Lock checks are skipped for issues without `verification.md`. Quick fixes can use the same files when `/sdd-quick` adds a regression test.

**After merge or rebase:** bringing `main` into your branch can change locked file contents (for example when Git resolves conflicts). `check --stage impl` still treats that as tampering until the lock is refreshed. A person (not the implementation agent) runs `check --stage relock --issue <name> --reason "<why>"` with a short reason. The command checks `verification.md` and locked paths, updates content hashes in `verification-lock.json`, and appends the reason to a `relocks` history array. Older lock files without `relocks` still work.

## Sync base branch (`sync-base`)

Close merges your configured base branch (default `main`) and runs `renumber`, `apply`, and `fp` against the **local** ref of that branch. If teammates merged pull requests, only `origin/main` moves until you fetch — a stale local `main` makes renumber pick colliding ids, merges miss commits, and `fp` base lookups (`git show main:…`) can be wrong.

**`/sdd-close`** runs `sync-base` first. The command:

1. Picks the remote from the base branch upstream, else `origin` if it exists, else the only remote when there is just one; with **no** remotes it prints a one-line note and exits successfully. Several remotes with no upstream stops and lists them.
2. Runs `git fetch <remote> +refs/heads/<baseBranch>:refs/remotes/<remote>/<baseBranch>`.
3. Creates or fast-forwards local `<baseBranch>` with `git fetch . refs/remotes/<remote>/<baseBranch>:refs/heads/<baseBranch>` — **without** checking out the base branch, so the **current** branch and its working tree stay as they are. If `<baseBranch>` is checked out in this repo or another worktree, git refuses the update and `sync-base` stops (run it from your feature branch, or `git pull --ff-only` where the base is checked out).
4. Stops with a non-zero exit if fetch fails, or if local base has commits not on the remote (ahead or diverged). It never resets your local commits.

```sh
node .agents/skills/sdd-scripts/sdd.mjs sync-base
node .agents/skills/sdd-scripts/sdd.mjs sync-base --base main
```

```mermaid
flowchart LR
  close["/sdd-close"] --> sync["sync-base"]
  sync --> merge["merge base branch"]
  merge --> apply["apply / renumber / fp"]
```

## Function points (`fp`)

The checker can **count custom function points (FP)** for one issue so you can compare issues or relate them to effort later. **sdd-orc does not measure time** — only a stable count from the spec delta.

Run on a feature branch (branch name = issue folder) or pass `--issue`:

```sh
node .agents/skills/sdd-scripts/sdd.mjs fp
node .agents/skills/sdd-scripts/sdd.mjs fp --issue invoice-fix --format json
```

| What | Points |
|---|---|
| `DATA-*` in `data.md` (internal data, low) | 7 each |
| `IF-*` with `Direction: Consumed` (external reference, low) | 5 each |
| `IF-*` with `Direction: Provided` | 4 each |
| Elementary **process** (`Process:` on each `REQ-*` in the issue delta) | **EI** 4, **EO** 5, **EQ** 4 per distinct process name (custom — not IFPUG/NESMA-certified) |
| `Process: none` on a REQ | 0 (REQ still listed in output) |
| `NFR-*`, steering, ADRs, structure-only delta | 0 |

Every **ADDED** or **MODIFIED** `REQ-*` in the issue delta must include `- Process: <name> (EI|EO|EQ)` or `- Process: none`. Pick the type from what the process does: **EI** = input that changes stored data or behavior; **EO** = output that includes calculation or derived data; **EQ** = simple retrieval or display (same rules as `/sdd-req`). Several requirements may share one name; **`fp` counts that process once**. Example: three REQs all tagged `- Process: Confirm order (EQ)` count as **one EQ = 4 FP**, not 12.

Counts come from **ADDED**, **MODIFIED**, and **REMOVED** items in the merged issue delta (`requirements.md`, plus `design.md` and `research.md` when present). Paths under `/steering/` are skipped; other delta file sections in those documents are included. Each **requirement id** is deduped **at most once per capability file** (REMOVED > MODIFIED > ADDED); **processes** are grouped by trimmed `Process:` name and type. **Process bucket** (for the EI/EO/EQ table): **REMOVED** when every REQ in the group is REMOVED; **MODIFIED** when any REQ in that process's group is MODIFIED or REMOVED (but not all REMOVED), or the process name appears on a REQ in **base-branch** specs (`git show` only); otherwise **ADDED**. **MODIFIED** and **REMOVED** processes use the same full EI/EO/EQ weight as **ADDED**. **Quick issues** (no `requirements.md`) are skipped. Results are printed to **stdout** only. For **REMOVED** `REQ-*` without `Process` in the delta, `fp` reads the id from **base-branch** `spec.md` (same order as REMOVED `IF-*`); missing process names appear as **unknown process (0 FP)**. For **REMOVED** `IF-*`, when the delta omits `Direction`, `fp` reads **`interfaces.md` on the base branch**. **MODIFIED** `IF-*` must include `Direction` in the delta or they count as **IF unset** (0 FP).

**Known limits (REMOVED `IF-*` and process lookup):** when lookup fails, output includes **`IF unset (0 FP)`** or **unknown process (0 FP)** (not a silent zero). (1) **Stale or missing local base** — **`/sdd-pr`** and **`/sdd-close`** run `sync-base` first so `fp` reads an up-to-date local `main` (or your configured `baseBranch`) before counting. If you run **`fp` by hand** on a clone with no local base branch (for example `git clone -b <feature>`), REMOVED IF can still score 0 and REMOVED REQ without `Process:` still appears on the **unknown process (0 FP)** line; add `- Process:` in the REMOVED block if you need the name in the report. When the base branch is missing locally, a process whose REQs in this issue are all **ADDED** is labelled **ADDED** rather than **MODIFIED** in the table; the FP total is unchanged. (2) **Same branch, earlier issue added the IF** — a later issue removes it; after apply it is not on the base branch, so REMOVED IF scores 0. (3) **Monorepo subdirectory** — git paths are from the repository root (same as `renumber`); after apply, REMOVED IF may score 0 when the checker runs outside that layout. (4) **Before apply** — `Direction` is taken from working-tree knowledge first; uncommitted edits can change the score until you commit (close normally runs after a passing check, so PR function-point totals stay stable).

Pass **`--base <ref>`** to count against a specific base ref when you run `fp` manually. **`/sdd-pr`** runs `sync-base`, then `fp --format json`, for the **Function points** section in the pull request body it prints (total; **DATA**, **EI**, **EO**, **EQ**, and **IF** rows with ADDED/MODIFIED/REMOVED counts; REQ and distinct process counts; optional **Process: none**, **unknown process**, **IF unset**, and **NFR** lines at 0 FP; quick issues get a one-line “not counted” note only). If you run **`/sdd-fix`** or merge the base branch during review, rerun **`/sdd-pr`** and update the **Function points** section in the pull request body. **`/sdd-close`** runs `fp --format json` after it merges the base and prints the current **Function points** section so you can paste it into the pull request body when it differs from what `/sdd-pr` showed.

## Skills included

`/sdd-init`, `/sdd-proto`, `/sdd-req`, `/sdd-design`, `/sdd-verify`, `/sdd-impl`, `/sdd-fix`, `/sdd-pr`, `/sdd-close`, `/sdd-lessons`, `/sdd-quick`, `/sdd-reverse`, `/sdd-steering`.

## Which path to take

After `/sdd-init` creates the change summary file, it picks the path for you and names the next skill (for example `/sdd-quick` or `/sdd-req`). Create the branch and follow that skill.

```mermaid
flowchart TD
  init["/sdd-init"] --> branch["git checkout -b name"]
  branch --> route{Kind of change}
  route -->|Small fix, no spec or steering change| quickPath["/sdd-quick → /sdd-pr → review → /sdd-close"]
  route -->|Write down behavior that already exists| revPath["/sdd-reverse → /sdd-pr → review → /sdd-close"]
  route -->|New feature or spec change| fullPath["/sdd-req … /sdd-pr → review → /sdd-close"]
  quickPath --> noteQuick["Proposal only, no requirements or design docs"]
  revPath --> noteRev["Add requirements to match the code"]
```

### Normal feature

New behavior or a spec change. After init points you to `/sdd-req` (or optional `/sdd-proto` first when the customer should try the UX before specs):

```mermaid
flowchart LR
  Pt["/sdd-proto"] -. optional .-> R["/sdd-req"]
  R --> V["/sdd-verify"]
  R -. optional .-> D["/sdd-design"]
  D --> V
  V --> I["/sdd-impl"]
  I --> F{Drift?}
  F -->|yes| X["/sdd-fix"]
  X --> I
  F -->|no| P["/sdd-pr"]
  P --> Rv{Review OK?}
  Rv -->|fixes| X
  Rv -->|yes| C["/sdd-close"]
```

The default path is **req → verify → impl**. **`/sdd-init`** sets `- Customer prototype: needed` or `skip` in `proposal.md` and names `/sdd-proto` or `/sdd-req`. Run **`/sdd-proto`** when needed: grow UI on the same branch in the real app with **`PROTO-TEMP`** markers (fake data, mocks, scenario/error switcher bars), or optional throwaway `docs/issues/<name>/proto/`, plus `questions.md` and `intent.md` in the issue folder. `check` allows `PROTO-TEMP` through verify; **`/sdd-impl`** must leave zero markers in app code (`PROTO_TEMP_REMAINING`). Bugs, refactors, and clear specs use `skip`. Run **`/sdd-design`** between req and verify when the change is hard to reverse or high risk (for example database schema, authentication, external integrations, or cross-cutting architecture). When `design.md` exists, the checker still validates traceability and design sections as before. `status` and `next` guide `/sdd-proto` until customer `intent.md` is approved.

Steps (**agent chat** unless noted):

1. **Agent chat:** `/sdd-init` on the base branch (creates the change summary; no branch yet).
2. **Terminal:** `git checkout -b <name>` (same name as the issue folder init chose).
3. **Agent chat:** optional `/sdd-proto` when init suggests it, then `/sdd-req` → `/sdd-verify` → `/sdd-impl` (add `/sdd-design` before verify when needed); commit docs as each skill says. If docs or code drift, `/sdd-fix` then continue.
4. **Agent chat:** `/sdd-pr` runs `sync-base`, then prints pull request title and body (including function points). **You** open the pull request and get review. Fix review findings with `/sdd-fix` on the same branch while the issue directory still exists. If you **`/sdd-fix`** or merge the base during review, rerun **`/sdd-pr`** and update the **Function points** section in the pull request body.
5. **Agent chat:** After approval, `/sdd-close` runs `sync-base`, merges the base branch, updates permanent docs, prints the current **Function points** section for you to paste into the pull request body if it differs from `/sdd-pr`, removes the issue folder, and commits. **Terminal:** push the close commit to the **same** pull request; a human merges. You do not need a full re-review after close — close only lands the delta in permanent docs, renumbers ids, and deletes the issue directory; CI `check` covers the result. **After close**, further changes are a new issue.

After the pull request is **merged**, delete the feature branch when you no longer need it: check out the base branch, `git branch -d <name>` locally, and `git push <remote> --delete <name>` on the remote if it still exists.

During review or close, when you merge the base branch into the feature branch to resolve conflicts, locked test files may change. The implementation agent must not update `verification-lock.json` by itself; a person runs `check --stage relock --issue <name> --reason "<why>"` and commits the lock (see `/sdd-pr` and `/sdd-impl` skills).

### Quick (small change)

A small fix that does not change requirements, steering, or decision records. Same steps 1–2 as above, then **agent chat** `/sdd-quick` (proposal and implementation only) → `/sdd-pr` → review → `/sdd-close`. The skill stops if a spec or steering update is needed.

### Reverse (document existing behavior)

Use reverse when the **code already behaves a certain way** but specs do not describe it yet. Typical cases: right after you adopt SDD on an existing app (backfill specs from the code), or when you find behavior you want to keep and it is not written down. You do not need to spec everything at once; start with important areas or features you will change soon.

**How this differs from `/sdd-steering`:** Steering captures **project-wide** context (purpose, tech stack, repo layout). Run it once after install. Reverse writes **one feature’s** requirements in `specs/` from code that already exists, one change at a time.

Do **not** start with `/sdd-reverse` alone. On the **base branch**, open **agent chat** and paste something like:

```text
/sdd-init Record how invoice month-end closing works today in the specs. Do not change code.
```

The important part is that you are **documenting behavior that already exists**, not shipping new features or fixing bugs. Init may ask up to three short questions; keep your answers on that same goal.

After init finishes, it writes the change summary, classifies the work as **documentation-only** (no code change in the proposal), and tells you the next skill is **`/sdd-reverse`**. Then **terminal** `git checkout -b <name>`, **agent chat** `/sdd-reverse` → `/sdd-pr` → review → `/sdd-close`. Design and verification documents are often skipped; close still runs checks.

## Using with GitHub issues

Optional pattern when you track work in GitHub Issues (this package does not create issues or PRs; use a separate tracker skill or GitHub by hand).

1. **Agent chat:** On the base branch, `/sdd-init` once per planned change.
2. Create a GitHub issue for each change (tracker skill or manually).
3. Use a folder and branch name that starts with the issue number or key (example: `42-invoice-fix`).
4. **Terminal:** Commit the change summaries on the base branch.
5. **Terminal:** `git checkout -b <name>` per issue; **agent chat:** run skills through `/sdd-pr`, open the pull request, review, `/sdd-close` after approval. Link the PR to the issue (`Closes #42`) when you open it yourself or via your tracker skill.

## Lessons, close, and review

While you work, skills may append short notes to `docs/issues/<name>/feedback.md` on the branch (you do not edit this for daily spec work). Keep those commits on the branch so notes are not lost before close. At **`/sdd-close`**, the agent reads those notes and **records** updates under `docs/knowledge/lessons/`: what went wrong, why, and a candidate policy. New lessons start as **`candidate`**. **Occurrence log** = dated lines for when the problem actually happened (no issue folder names). **Review closes** = dates of closes that touched the lesson’s area when the policy held and no new occurrence was logged. **Last reviewed** = date of the lead’s last **`/sdd-lessons`** decision on that lesson (empty until then). Before the issue folder is removed, the agent asks a **short factual** question (“record these lesson entries?”) and writes `- Lessons:` lines in `feedback.md` for check. Close does **not** adopt policies into steering, change lesson status, or print `/sdd-init`.

A **lead** runs **`/sdd-lessons`** on a schedule (for example `/sdd-lessons review this month's lessons`). Outcomes: **adopt** → status **`trial`**; **reject** → **`rejected`**; **effective** → policy worked; **ineffective** → policy did not work; **hold** → status unchanged, only **Last reviewed** updated. Each lesson **`Target`** says where the policy should live:

| Target | Meaning |
| --- | --- |
| `steering` | Write into `knowledge/steering/` (agents read this). |
| `config-or-code` | Enforce via config or application code in the repo. |
| `sdd-orc-skill` | Change sdd-orc skills or the checker script. |
| `team-process` | A human team rule outside steering, config, code, and sdd-orc (for example record spec decisions in the backlog). On adopt, `/sdd-lessons` prints a short team-rule proposal to agree elsewhere — not `/sdd-init`. |

When you choose or confirm a **Target**, prefer **`config-or-code`** (tests, linters, types, scripts, CI) over **`steering`** whenever the rule can be enforced mechanically; use **`steering`** only for guidance that cannot reasonably live in config or code.

On adopt, steering and config lessons print **`/sdd-init ...`** for a **new issue**; sdd-orc-skill lessons print a change proposal for sdd-orc. **`/sdd-lessons`** shows each lesson in **exactly one** of groups **A–D** (date and count rules are in the skill): **A** — not yet judged; **B** — recurred after hold or reject; **C** — on trial and ready to judge effective; **D** — recurred after trial or effective. Lessons are never deleted; status lives in `lessons/`. Work skills read **steering** only, not lesson pages. Plain `check` may regenerate `lessons/index.md` when lesson pages change and prints a short note so you can commit the diff.

**Re-close** is when the branch already has a normal close, the issue folder is gone, you merged the base branch again, and you run **`/sdd-close`** in re-close mode (no feedback pass). If the same lesson file conflicted during that merge, keep the stricter status: rejected beats ineffective, then effective, trial, and candidate; keep the Reason from the winning rejected or ineffective side.

```mermaid
flowchart LR
  issue["issues/ feedback"] --> close["/sdd-close records"]
  close --> lessons["knowledge/lessons/"]
  lessons --> review["/sdd-lessons lead review"]
  review --> follow["printed follow-up"]
  follow --> newIssue["new issue or team agreement"]
```

## Where you decide (not the script)

| Skill | You |
|---|---|
| `/sdd-init` | Up to 3 questions about purpose, what changes, and what is out of scope |
| `/sdd-proto` | Customer questions from five lenses; in-app prototype with **`PROTO-TEMP`** (or optional `proto/` preview); `intent.md`; hand off to `/sdd-req` when Status is approved |
| `/sdd-req`, `/sdd-design`, `/sdd-reverse`, `/sdd-fix` | Up to 5 scored choices per round; each option is prefixed `[1]`–`[5]` where **5 is best** and the score is the agent’s recommendation (safety, then fit, then effort) |
| `/sdd-steering` Resync | When `steering/` already exists, run **`/sdd-steering`** again to compare docs to the code and accept, reject, or defer each reported difference |
| `/sdd-impl` | Complete `## Manual verification` items in `verification.md` (not auto-checked) |
| `/sdd-pr` | Copy pull request title and body (after implementation, before close) |
| `/sdd-close` | Resolve merge conflicts; if **renumber** stops on a capability **code** collision with the base branch, confirm the new code prefix it proposes; **confirm lesson records**; paste the **Function points** block from close when it differs from `/sdd-pr` |
| `/sdd-lessons` | **Lead:** adopt, reject, hold, mark effective, or mark ineffective; copy adoption follow-ups (`/sdd-init`, sdd-orc change, or team rule — does not edit steering) |

Quick path asks no questions. `/sdd-verify` asks no questions.

## Pull request CI (recommended)

```yaml
name: sdd
on:
  pull_request:
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 24
      - run: node .agents/skills/sdd-scripts/sdd.mjs check
```

Use `check` on trusted branches only. For fork pull requests, lint or parse checks are fine; avoid `--stage impl` on untrusted code because it executes verification commands in the shell.

Making this check required and keeping the branch up to date with the base branch are repository settings; this package does not enforce them.
