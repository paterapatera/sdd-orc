import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, test } from "node:test";
import { tempRepo } from "./helpers.mjs";
import { commitAll, prepareRepo, readRepo, sdd, seedBillingOnMain, writeLockedIssueBundle } from "./op-risk-helpers.mjs";
import { flushOperationalRiskReport, isFullScale, measureOp, resetReport, scaleSize } from "./op-risk-measure.mjs";

/**
 * Expected (SDD_SCALE unset → 10 issues/files smoke; SDD_SCALE=1 → 500):
 * - 2a add verify on N+1st issue: PASS
 * - 2a relock/impl/status --all/next: PASS with timings recorded
 * - 2b verify 500 files, relock, apply, impl with 1 tampered: PASS; VERIF_LOCK_TAMPERED on tampered run
 */

resetReport();

const N = scaleSize();
const TARGET_ISSUE = `scale-issue-${String(N).padStart(4, "0")}`;
const NEW_ISSUE = `scale-issue-${String(N + 1).padStart(4, "0")}`;
const BLOATED_ISSUE = "scale-bloated-locks";

function verificationMdForFiles(relPaths) {
  return [
    "# Mechanical verification",
    "",
    "## Commands",
    "- node -e \"process.exit(0)\"",
    "",
    "## Locked files",
    ...relPaths.map((f) => `- ${f}`),
    "",
    "## Manual verification",
    "",
    "- [x] scale sign-off",
    "",
  ].join("\n");
}

function seedManyIssues(dir, count) {
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/scale.js"), "// scale harness\n");
  for (let i = 1; i <= count; i += 1) {
    const name = `scale-issue-${String(i).padStart(4, "0")}`;
    const testRel = `test/scale/${name}.test.js`;
    const verificationText = verificationMdForFiles([testRel]);
    writeLockedIssueBundle(dir, name, testRel, verificationText);
  }
  const indexed = sdd(dir, ["index"]);
  if (indexed.status !== 0) throw new Error(indexed.stdout || indexed.stderr);
  commitAll(dir, `chore: seed ${count} locked issues`);
}

function seedBloatedIssue(dir, fileCount, relockHistoryCount) {
  const relPaths = [];
  fs.mkdirSync(path.join(dir, "test/scale-bloat"), { recursive: true });
  for (let i = 1; i <= fileCount; i += 1) {
    const rel = `test/scale-bloat/file-${String(i).padStart(4, "0")}.test.js`;
    fs.writeFileSync(path.join(dir, rel), `it('REQ-INV-NEW-1 f${i}', () => {});\n`);
    relPaths.push(rel);
  }
  const issueDir = path.join(dir, "docs/issues", BLOATED_ISSUE);
  fs.mkdirSync(issueDir, { recursive: true });
  fs.writeFileSync(
    path.join(issueDir, "proposal.md"),
    `# ${BLOATED_ISSUE}

## Why
- Background: lock bloat
- Affected: CI
- Outcome: measure hashing

## What Changes
- One issue with many locked files

## Impact
- Type: chore
- Capabilities:
  - Changed: /specs/billing/invoice
- Steering: none
- Decisions: none
- Code: src/scale.js

## Out of Scope
- none
`,
  );
  const reqLines = [
    "# Requirements",
    "",
    "## Context",
    "- Actors: CI",
    "- Current behavior: seeded billing",
    "- Assumptions:",
    "  - none",
    "",
    "## Open Questions",
    "",
    "# Delta",
    "",
    "## Coverage",
    "| capability | spec.md | interfaces.md | data.md | quality.md |",
    "|---|---|---|---|---|",
    "| /specs/billing/invoice | changed | no change: no contract | no change: no persisted data | no change: no quality target |",
    "",
    "## /specs/billing/invoice/spec.md",
    "",
    "### ADDED",
    "#### REQ-INV-NEW-1: Bloated lock corpus",
    "- Process: Bloat hash sweep (EO)",
    "When bloat test runs, the system SHALL hash every locked file.",
    "",
    "##### Scenario: bloat sweep",
    "- **Given** locked files",
    "- **When** sweep runs",
    "- **Then** hashes match",
    "",
  ];
  fs.writeFileSync(path.join(issueDir, "requirements.md"), reqLines.join("\n"));
  fs.writeFileSync(
    path.join(issueDir, "design.md"),
    `# Design

## Requirements Traceability
| ID | Components | Test Level |
|---|---|---|
| REQ-INV-NEW-1 | Scale | Unit |

## Testing Strategy
| Test Level | Runs on | Notes |
|---|---|---|
| Unit | Local | bloated lock corpus |
`,
  );
  fs.writeFileSync(path.join(dir, "src/scale-bloat.js"), "// REQ-INV-NEW-1\n");
  const verificationText = verificationMdForFiles(relPaths);
  fs.writeFileSync(path.join(issueDir, "verification.md"), verificationText);
  fs.writeFileSync(path.join(issueDir, ".scale-relock-seed-count"), String(relockHistoryCount));
}

test("simulation 2a — many open issues with locks (scale-sized)", { timeout: 900_000 }, () => {
  const dir = tempRepo();
  prepareRepo(dir);
  seedBillingOnMain(dir);

  seedManyIssues(dir, N);

  // Add: new issue + verify lock
  const newTest = `test/scale/${NEW_ISSUE}.test.js`;
  fs.mkdirSync(path.dirname(path.join(dir, newTest)), { recursive: true });
  fs.writeFileSync(path.join(dir, newTest), `// REQ-INV-NEW-1 ${NEW_ISSUE}\n`);
  writeLockedIssueBundle(dir, NEW_ISSUE, newTest, verificationMdForFiles([newTest]).replace("REQ-SCALE", "REQ-INV"));
  const issueDir = path.join(dir, "docs/issues", NEW_ISSUE);
  fs.rmSync(path.join(issueDir, "verification-lock.json"), { force: true });
  fs.writeFileSync(
    path.join(issueDir, "requirements.md"),
    readRepo(dir, `docs/issues/${NEW_ISSUE}/requirements.md`),
  );

  writeLockedIssueBundle(dir, NEW_ISSUE, newTest, verificationMdForFiles([newTest]));
  fs.rmSync(path.join(issueDir, "verification-lock.json"), { force: true });

  const addRow = measureOp("2a", `add issue ${N + 1} + verify lock (N=${N})`, () => {
    fs.writeFileSync(
      path.join(issueDir, "requirements.md"),
      `# Requirements

## Context
- Actors: CI
- Current behavior: ${N} open issues
- Assumptions:
  - none

## Open Questions

# Delta

## Coverage
| capability | spec.md | interfaces.md | data.md | quality.md |
|---|---|---|---|---|
| /specs/billing/invoice | changed | no change: no contract | no change: no persisted data | no change: no quality target |

## /specs/billing/invoice/spec.md

### ADDED
#### REQ-INV-NEW-1: Register scale follow-up
- Process: Scale follow-up (EO)
When the scale corpus grows, the system SHALL register the follow-up requirement.

##### Scenario: add path
- **Given** scale corpus
- **When** added
- **Then** ok
`,
    );
    fs.writeFileSync(path.join(issueDir, "verification.md"), verificationMdForFiles([newTest]));
    assert.equal(sdd(dir, ["stamp", "--issue", NEW_ISSUE]).status, 0);
    const verify = sdd(dir, ["check", "--stage", "verify", "--issue", NEW_ISSUE]);
    return {
      pass: verify.status === 0,
      findings: verify.status === 0 ? [] : [verify.stdout],
    };
  });
  assert.equal(addRow.pass, true);

  const updateRow = measureOp("2a", `relock issue ${TARGET_ISSUE}`, () => {
    const rel = `test/scale/${TARGET_ISSUE}.test.js`;
    const abs = path.join(dir, rel);
    fs.writeFileSync(abs, `${fs.readFileSync(abs, "utf8")}\n// touch\n`);
    const relock = sdd(dir, ["check", "--stage", "relock", "--issue", TARGET_ISSUE, "--reason", "scale test"]);
    return { pass: relock.status === 0, findings: relock.status === 0 ? [] : [relock.stdout] };
  });
  assert.equal(updateRow.pass, true);

  const implRow = measureOp("2a", `impl check ${TARGET_ISSUE}`, () => {
    sdd(dir, ["stamp", "--issue", TARGET_ISSUE]);
    const impl = sdd(dir, ["check", "--stage", "impl", "--issue", TARGET_ISSUE]);
    return { pass: impl.status === 0, findings: impl.status === 0 ? [] : [impl.stdout] };
  });
  assert.equal(implRow.pass, true);

  const statusRow = measureOp("2a", `status --all (N=${N})`, () => {
    const status = sdd(dir, ["status", "--all", "--format", "json"]);
    if (status.status !== 0) return { pass: false, findings: [status.stdout] };
    const body = JSON.parse(status.stdout);
    const count = body.issues?.length ?? 0;
    return {
      pass: count >= N,
      findings: [`issue count reported: ${count}`],
    };
  });
  assert.equal(statusRow.pass, true);

  const nextRow = measureOp("2a", `next --issue ${TARGET_ISSUE}`, () => {
    const next = sdd(dir, ["next", "--issue", TARGET_ISSUE]);
    return { pass: next.status === 0, findings: next.status === 0 ? [] : [next.stdout] };
  });
  assert.equal(nextRow.pass, true);
});

test("simulation 2b — one issue, many locked files and relock history", { timeout: 900_000 }, () => {
  const fileCount = N;
  const relockSeed = isFullScale() ? 50 : 5;
  const dir = tempRepo();
  prepareRepo(dir);
  seedBillingOnMain(dir);
  seedBloatedIssue(dir, fileCount, relockSeed);
  sdd(dir, ["stamp", "--issue", BLOATED_ISSUE]);

  const verifyRow = measureOp("2b", `verify lock ${fileCount} files`, () => {
    const verify = sdd(dir, ["check", "--stage", "verify", "--issue", BLOATED_ISSUE]);
    return {
      pass: verify.status === 0,
      findings: verify.status === 0 ? [`locked file count ${fileCount}`] : [verify.stdout],
    };
  });
  assert.equal(verifyRow.pass, true);

  // Seed bloated relocks by repeated micro-relocks (bounded for smoke)
  for (let i = 0; i < relockSeed; i += 1) {
    const rel = `test/scale-bloat/file-${String((i % fileCount) + 1).padStart(4, "0")}.test.js`;
    fs.writeFileSync(path.join(dir, rel), `${fs.readFileSync(path.join(dir, rel), "utf8")}// r${i}\n`);
    sdd(dir, ["check", "--stage", "relock", "--issue", BLOATED_ISSUE, "--reason", `scale history ${i}`]);
  }

  const relockRow = measureOp("2b", `relock after bulk history (${relockSeed} prior)`, () => {
    const rel = "test/scale-bloat/file-0001.test.js";
    fs.writeFileSync(path.join(dir, rel), `${fs.readFileSync(path.join(dir, rel), "utf8")}// final-touch\n`);
    const relock = sdd(dir, ["check", "--stage", "relock", "--issue", BLOATED_ISSUE, "--reason", "scale test"]);
    const lock = JSON.parse(readRepo(dir, `docs/issues/${BLOATED_ISSUE}/verification-lock.json`));
    return {
      pass: relock.status === 0 && (lock.relocks?.length ?? 0) >= relockSeed,
      findings: [`relocks.length=${lock.relocks?.length ?? 0}`],
    };
  });
  assert.equal(relockRow.pass, true);

  const tamperRel = fileCount >= 500 ? "test/scale-bloat/file-0500.test.js" : "test/scale-bloat/file-0001.test.js";
  const tamperPath = path.join(dir, tamperRel);
  fs.writeFileSync(tamperPath, `${fs.readFileSync(tamperPath, "utf8")}// tampered\n`);

  const tamperRow = measureOp("2b", "impl with 1 tampered file of N", () => {
    const impl = sdd(dir, ["check", "--stage", "impl", "--issue", BLOATED_ISSUE]);
    const tampered = /VERIF_LOCK_TAMPERED/.test(impl.stdout);
    return {
      pass: impl.status !== 0 && tampered,
      findings: tampered ? ["VERIF_LOCK_TAMPERED"] : [impl.stdout],
    };
  });
  assert.equal(tamperRow.pass, true);

  fs.writeFileSync(tamperPath, fs.readFileSync(tamperPath, "utf8").replace("// tampered", ""));
  const relockFix = sdd(dir, ["check", "--stage", "relock", "--issue", BLOATED_ISSUE, "--reason", "fix tamper for clean exit"]);
  assert.equal(relockFix.status, 0, relockFix.stdout);

  const implOkRow = measureOp("2b", "impl after relock fix (pre-apply)", () => {
    const impl = sdd(dir, ["check", "--stage", "impl", "--issue", BLOATED_ISSUE]);
    return { pass: impl.status === 0, findings: impl.status === 0 ? [] : [impl.stdout] };
  });
  assert.equal(implOkRow.pass, true);

  const applyRow = measureOp("2b", "apply (renumber + lock hash refresh)", () => {
    sdd(dir, ["stamp", "--issue", BLOATED_ISSUE]);
    const applied = sdd(dir, ["apply", "--issue", BLOATED_ISSUE]);
    return { pass: applied.status === 0, findings: applied.status === 0 ? [] : [applied.stdout] };
  });
  assert.equal(applyRow.pass, true);
});

after(() => {
  flushOperationalRiskReport();
});