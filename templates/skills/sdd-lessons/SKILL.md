---
name: sdd-lessons
description: Review lesson candidates and decide adoption, rejection, or hold. Use when a lead runs /sdd-lessons.
---

# sdd-lessons

Docs directory: `__SDD_DOCS_DIR__`. Write bodies in `__SDD_LANG__`. Base branch: `__SDD_BASE_BRANCH__`.

Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope setup` first. Stop unless it passes.

**Audience:** a lead (tech lead, EM, or designated owner), on any cadence (weekly, monthly, or ad hoc). Juniors use **`/sdd-close`** to record only; this skill decides policy adoption.

**Scope:** read and write **`__SDD_KNOWLEDGE_DIR__/lessons/`** only (pages and index). Never edit specs, decisions, steering, or issue directories. Never apply steering changes here — adoption for most targets prints a follow-up for the person to run in a **new issue** or outside the repo (see **Targets** below; `team-process` is different).

**Branch:** use a docs branch name that is **not** an issue folder name (for example `docs-lessons-review-2026-11`), or stay on the current branch. Commit as `docs: <description>` in `__SDD_LANG__` on that branch when finished. Do not push or open a pull request from this skill.

## Steps

1. Read every `__SDD_KNOWLEDGE_DIR__/lessons/*.md` page and `lessons/index.md`. Read `__SDD_KNOWLEDGE_DIR__/steering/` when you need wording for the **判断の材料 / Why listed** column (for example whether steering already states the policy). Steering text is **not** a grouping condition.

2. **Present the review** in `__SDD_LANG__` using the fixed structure below (translate headings and column labels; keep column order and group order).

   **Shared term:** **Recurred since last review** means at least one **Occurrence log** date is **after** the **Last reviewed** date (`## Last reviewed`: one `YYYY-MM-DD`). When Last reviewed is **empty** or the section is missing, that phrase does not apply (except for group **D** below, which defines its own rule for `trial` / `effective`). **After** compares calendar dates only and means **strictly later** (`YYYY-MM-DD`): a **Review closes** line on the **same day** as Last reviewed does not count toward **C**; after a hold in **C** on that day, the lesson lists in **C** again once close adds a **Review closes** date on a **later** day (when the count rule still holds).

   **Groups (mutually exclusive — each lesson matches at most one, or none):**

   - **A** — Status `candidate` and Last reviewed is **empty** (never judged in a prior `/sdd-lessons` round). Choices: adopt / reject (Reason required on reject) / hold.
   - **B** — Status `candidate` or `rejected`, Last reviewed is **non-empty**, and **recurred since last review**. Choices: adopt / reject (Reason required on reject) / hold.
   - **C** — Status `trial`, **Review closes** has at least **3** dates **after** the latest **Occurrence log** date, **and** at least one of those **Review closes** dates is **after** Last reviewed. Choices: effective / hold. **Tie:** if a lesson meets both **C** and **D**, list it in **D** only.
   - **D** — Status `trial` or `effective`, and it **recurred since last review**. For `trial` or `effective` with **empty** Last reviewed, treat **every** Occurrence log line as recurrence (the lesson is in **D**). Choices: ineffective (Reason required) / hold. A `trial` with empty Last reviewed (only if hand-edited) and **any** Occurrence log line is in **D**, not **C**.

   **Not listed** (omit from all tables): for example `candidate` or `rejected` with Last reviewed set but **no** log after that date (held or rejected with nothing new); `ineffective`; `effective` with Last reviewed set and **no** log after it; `trial` with enough **Review closes** after the latest log but **none** after Last reviewed (held in **C** earlier — wait for close to add a new **Review closes** line after that review); `trial` that meets neither **C** nor **D**.

   Display headings in order **A → B → C → D**; skip empty groups. If every group is empty, say there is nothing to review (one short sentence) and **stop**.

   **Output rules:**
   - One `##` heading per non-empty group:
     - ja: `A 未判断の候補` / en: `A Undecided candidates`
     - ja: `B 前回の見直し以降に再発` / en: `B Recurrence since last review`
     - ja: `C 「有効」に上げられるもの` / en: `C Ready to mark effective`
     - ja: `D 「効かなかった」の候補` / en: `D Ineffective candidates`
   - Under each heading, one Markdown table:
     - ja: `No.` | `教訓` | `状態` | `Target` | `回数` | `最後に起きた日` | `方針` | `判断の材料`
     - en: `No.` | `Lesson` | `Status` | `Target` | `Count` | `Last occurred` | `Policy` | `Why listed`
   - **教訓 / Lesson:** H1 title and `` `slug` ``. **判断の材料 / Why listed:** one line (for example `Last reviewed 2026-11-01 より新しい log`, `Review closes 3件`, or `steering/tech.md に同じ方針あり` — steering match is **informational only**).
   - Number rows **1, 2, 3…** continuously across all groups.

   For each numbered row, show allowed choices (matching the group above) and a recommended default. Ask the lead to reply in **one message** (ja example: `1 採用, 2 効かなかった: 理由, 3 保留`). **Any row not mentioned is hold.**

   See **Example review output** below.

3. **After the lead’s reply**, show a **short summary** (before writing files): Status, Reason, Last reviewed, and every adoption follow-up you will print (`/sdd-init`, sdd-orc-skill proposal, or team rule proposal). Proceed when clear.

   Apply decisions and **Last reviewed** (today’s date, or the latest **Occurrence log** date reviewed in this session, whichever is **later**):
   - **Hold** (any group): update Last reviewed only; no Status change. A **hold** in **A** or **B** sets Last reviewed so a **later** recurrence (new log after that date) lists the lesson in **B**, not **A**. A **hold** in **C** sets Last reviewed so the lesson stays off the list until close adds a **Review closes** date **after** that Last reviewed (then **C** can apply again if the count rule is still met).
   - **Reject (A/B):** Status `rejected`, **Reason** required, **Target unchanged**, Last reviewed as above (later recurrence → **B** if still `rejected` or back to `candidate` only if you changed status — normally **B** for `rejected` with new log).
   - **Adopt (A/B):** Status `trial`, confirm **Target**, Last reviewed as above; print the follow-up for that Target (see **Targets** below). Do not edit steering in this skill.
   - **Effective (C):** Status `effective`, empty Reason, Last reviewed as above.
   - **Ineffective (D):** Status `ineffective`, **Reason** required, Occurrence log unchanged, Last reviewed as above.

### Targets

Each lesson **`## Target`** is where the policy must eventually live. Close sets a provisional Target; the lead may correct it on adopt.

When **choosing or confirming Target** on adopt, **prefer `config-or-code`** (tests, linters, types, scripts, CI) over **`steering`** whenever the rule can be enforced mechanically. Reserve **`steering`** for guidance that cannot reasonably be enforced in config or code.

When a **`steering`** lesson **recurs** (for example group **D** — ineffective candidate), consider **moving Target to `config-or-code`** rather than adding more steering prose.

| Target | Meaning | On adopt (A/B) |
| --- | --- | --- |
| `steering` | Belongs in `__SDD_KNOWLEDGE_DIR__/steering/` (AI-read product and engineering context). | One **`/sdd-init ...`** chat line with the usual Impact shape; Steering lists the files to change. |
| `config-or-code` | Enforced in repo config or application code (not steering prose alone). | One **`/sdd-init ...`** chat line; Impact **Code** describes what to change. Add `- Enforced-by: <repo-relative path or command>` on the lesson when Status is `trial` or `effective` (`check --scope knowledge` validates it). |
| `sdd-orc-skill` | Enforced by changing this project's sdd-orc skills or the bundled checker. | Short proposal to open an sdd-orc change (which skill or checker rule). No steering edit here. |
| `team-process` | A **human team** rule or operating procedure **outside** steering, config, code, and sdd-orc (for example: record spec-related decisions in the backlog before requirements work; reviewer checklists; who must approve what). Not something agents enforce by editing docs in this repo. | A short **team rule proposal** (see below). **Do not** print **`/sdd-init`** and **do not** edit steering. |

**Team rule proposal** (`team-process` only, after adopt): a few lines in `__SDD_LANG__` for the lead to copy into the team's usual place (chat, meeting notes, team wiki, tracker how-we-work doc — whatever the team already uses). Use the lesson **Policy** as the rule text; optional one-line **Why**. Do not invent new statuses, files, or approval workflows beyond what the lesson already states.

```markdown
Team rule (propose to the team):

- Rule: <Policy sentence from the lesson>
- Why: <optional one line from Why>
```

4. Write only changed lesson pages under `__SDD_KNOWLEDGE_DIR__/lessons/`. Regenerate the index: `__SDD_RUNTIME__ __SDD_SCRIPT__ index`.

5. Run `__SDD_RUNTIME__ __SDD_SCRIPT__ check --scope knowledge`. Fix validation errors before commit.

6. Commit on the current branch as `docs: <description>` in `__SDD_LANG__`.

Do not delete lesson pages.

### Example review output

Use this shape in `__SDD_LANG__` (ja below). `trace-gap`: **A** (candidate, empty Last reviewed). `held-hint`: **B** (candidate, Last reviewed set, new log). `empty-hint`: **D** (trial, empty Last reviewed — recurrence for D).

```markdown
## A 未判断の候補

| No. | 教訓 | 状態 | Target | 回数 | 最後に起きた日 | 方針 | 判断の材料 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | タスクの Requirements 漏れ `trace-gap` | candidate | steering | 1 | 2026-11-01 | 非手動の minor には Requirements を書く | 未判断（Last reviewed 空） |

## B 前回の見直し以降に再発

| No. | 教訓 | 状態 | Target | 回数 | 最後に起きた日 | 方針 | 判断の材料 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 保留後に再発 `held-hint` | candidate | steering | 2 | 2026-11-05 | 空状態の案内を必ず出す | Last reviewed 2026-11-01 より新しい log |

## D 「効かなかった」の候補

| No. | 教訓 | 状態 | Target | 回数 | 最後に起きた日 | 方針 | 判断の材料 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 3 | 空一覧の案内不足 `empty-hint` | trial | steering | 2 | 2026-11-02 | 空一覧時は案内文を必ず出す | trial・Last reviewed 空・再発（steering/tech.md に同じ方針あり） |

**おすすめ:** 1 → 採用 / 2 → 採用 / 3 → 効かなかった: 案内は既に steering にある

**返答例:** `1 採用, 2 保留, 3 効かなかった: steering に同方針があるのに再発`（書いていない番号は保留）
```
