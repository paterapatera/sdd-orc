import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, test } from "node:test";
import { tempRepo } from "./helpers.mjs";
import {
  addOrigin,
  bareRemote,
  cloneRepo,
  closeIssueAndMergeToMain,
  commitAll,
  git,
  prepareRepo,
  pushOrigin,
  readRepo,
  runWorkflowThroughImpl,
  sdd,
  seedBillingOnMain,
  writeCapabilityIssue,
  writeVerificationForIssue,
} from "./op-risk-helpers.mjs";
import { flushOperationalRiskReport, measureOp, resetReport } from "./op-risk-measure.mjs";

/**
 * Scripted simulation (not live operator chat).
 *
 * Expected:
 * - 1a PASS: disjoint verification-lock.json per issue; REQ-INV-2/3 after renumber; no cross-issue lock overwrite.
 * - 1b PASS: shared file → VERIF_LOCK_TAMPERED on impl; relock → VERIF_RELOCKED; impl/close PASS.
 */

resetReport();

const PARALLEL_ISSUES = [
  { issue: "risk-par-a", branch: "feature/risk-par-a", testFile: "test/risk-par-a.test.js", srcFile: "src/risk-par-a.js" },
  { issue: "risk-par-b", branch: "feature/risk-par-b", testFile: "test/risk-par-b.test.js", srcFile: "src/risk-par-b.js" },
  { issue: "risk-par-c", branch: "feature/risk-par-c", testFile: "test/risk-par-c.test.js", srcFile: "src/risk-par-c.js" },
];

function setupHubWithBilling() {
  const bare = bareRemote();
  const hub = tempRepo();
  prepareRepo(hub);
  seedBillingOnMain(hub);
  addOrigin(hub, bare);
  pushOrigin(hub);
  return { bare, hub };
}

function bootstrapClone(bare, branch) {
  const clone = cloneRepo(bare);
  git(["checkout", "-b", branch], clone);
  return clone;
}

test("simulation 1a — three clones, disjoint locked test files, sequential merge to main", () => {
  const row = measureOp("1a", "full parallel disjoint workflow", () => {
    const { bare, hub } = setupHubWithBilling();
    const clones = PARALLEL_ISSUES.map(({ branch }) => bootstrapClone(bare, branch));
    const findings = [];

    for (let i = 0; i < PARALLEL_ISSUES.length; i += 1) {
      const spec = PARALLEL_ISSUES[i];
      const clone = clones[i];
      writeCapabilityIssue(clone, spec.issue, {
        testFile: spec.testFile,
        srcFile: spec.srcFile,
        reqTitle: `Parallel billing extension ${String.fromCharCode(65 + i)}`,
        processName: `Parallel lane ${String.fromCharCode(65 + i)}`,
        scenarioLabel: `Lane ${String.fromCharCode(65 + i)} happy path`,
        laneTag: `lane-${String.fromCharCode(65 + i)}`,
      });
      writeVerificationForIssue(clone, spec.issue, spec.testFile);
      commitAll(clone, `docs: ${spec.issue} proposal and verification`);
      const flow = runWorkflowThroughImpl(clone, spec.issue);
      if (!flow.pass) findings.push(...flow.findings);
      const ownLock = path.join(clone, "docs/issues", spec.issue, "verification-lock.json");
      if (!fs.existsSync(ownLock)) findings.push(`missing lock on ${spec.issue}`);
    }

    for (let i = 0; i < PARALLEL_ISSUES.length; i += 1) {
      const spec = PARALLEL_ISSUES[i];
      const clone = clones[i];
      const merge = closeIssueAndMergeToMain(hub, bare, clone, spec.branch, spec.issue);
      if (!merge.pass) findings.push(...merge.findings);
      const lockPath = `docs/issues/${spec.issue}/verification-lock.json`;
      if (!fs.existsSync(path.join(hub, lockPath))) findings.push(`missing ${lockPath} on main after merge`);
      for (let j = 0; j < clones.length; j += 1) {
        if (j === i) continue;
        git(["fetch", "origin"], clones[j]);
        git(["merge", "main", "-m", "sync merged main"], clones[j]);
      }
    }

    const specText = readRepo(hub, "docs/knowledge/specs/billing/invoice/spec.md");
    for (const id of ["REQ-INV-1", "REQ-INV-2", "REQ-INV-3", "REQ-INV-4"]) {
      if (!specText.includes(id)) findings.push(`main spec missing ${id}`);
    }
    if (/REQ-INV-NEW-1/.test(specText)) findings.push("provisional REQ-INV-NEW-1 still on main spec");

    const lockA = JSON.parse(readRepo(hub, "docs/issues/risk-par-a/verification-lock.json"));
    const lockB = JSON.parse(readRepo(hub, "docs/issues/risk-par-b/verification-lock.json"));
    if (!lockA.files["test/risk-par-a.test.js"] || !lockB.files["test/risk-par-b.test.js"]) {
      findings.push("lock file entries missing per-issue paths on main");
    }
    if (JSON.stringify(lockA) === JSON.stringify(lockB)) findings.push("lock JSON collision on main");

    return { pass: findings.length === 0, findings };
  });
  assert.equal(row.pass, true, row.findings?.join("; "));
});

test("simulation 1b — shared locked test file, merge, relock, impl and close", () => {
  let rewrittenObserved = false;
  const row = measureOp("1b", "shared lock merge + relock workflow", () => {
    const { bare, hub } = setupHubWithBilling();
    const sharedTest = "test/risk-shared.test.js";
    const branchA = "feature/risk-shared-a";
    const branchB = "feature/risk-shared-b";
    const issueA = "risk-shared-a";
    const issueB = "risk-shared-b";
    const findings = [];

    const cloneA = bootstrapClone(bare, branchA);
    const cloneB = bootstrapClone(bare, branchB);

    writeCapabilityIssue(cloneA, issueA, {
      testFile: sharedTest,
      srcFile: "src/risk-shared-a.js",
      reqTitle: "Shared lock lane A",
      processName: "Shared lane A",
      scenarioLabel: "Shared lane A path",
      laneTag: "shared-a",
    });
    writeVerificationForIssue(cloneA, issueA, sharedTest);
    commitAll(cloneA, "docs: shared A");
    if (!runWorkflowThroughImpl(cloneA, issueA).pass) findings.push("clone A impl failed before edit");
    fs.writeFileSync(path.join(cloneA, sharedTest), "it('REQ-INV-NEW-1 branch-a', () => {});\n");
    commitAll(cloneA, "test: branch A content");
    const relockA = sdd(cloneA, ["check", "--stage", "relock", "--issue", issueA, "--reason", "Finalize shared test before merge"]);
    if (relockA.status !== 0) findings.push(`clone A relock: ${relockA.stdout}`);
    const mergeA = closeIssueAndMergeToMain(hub, bare, cloneA, branchA, issueA);
    if (!mergeA.pass) findings.push(...mergeA.findings);

    writeCapabilityIssue(cloneB, issueB, {
      testFile: sharedTest,
      srcFile: "src/risk-shared-b.js",
      reqTitle: "Shared lock lane B",
      processName: "Shared lane B",
      scenarioLabel: "Shared lane B path",
      laneTag: "shared-b",
    });
    writeVerificationForIssue(cloneB, issueB, sharedTest);
    commitAll(cloneB, "docs: shared B");
    if (sdd(cloneB, ["stamp", "--issue", issueB]).status !== 0) findings.push("clone B stamp failed");
    if (sdd(cloneB, ["check", "--stage", "verify", "--issue", issueB]).status !== 0) findings.push("clone B verify lock failed");

    if (sdd(cloneB, ["sync-base"]).status !== 0) findings.push("clone B sync-base failed");
    const mergeMain = git(["merge", "main", "-m", "merge main into shared B"], cloneB);
    const mergeHadConflict = mergeMain.status !== 0;
    if (mergeHadConflict && !/CONFLICT/.test(mergeMain.stderr + mergeMain.stdout)) {
      findings.push(`merge main into B: ${mergeMain.stderr || mergeMain.stdout}`);
    }
    findings.push(mergeHadConflict ? "git merge main: CONFLICT on shared test file (expected)" : "git merge main: clean");

    const resolved = "it('REQ-INV-NEW-1 merged-ab', () => {});\n";
    fs.writeFileSync(path.join(cloneB, sharedTest), resolved);
    commitAll(cloneB, "test: resolve shared file after merge");

    const tampered = sdd(cloneB, ["check", "--stage", "impl", "--issue", issueB]);
    if (tampered.status === 0) findings.push("expected impl failure before relock");
    if (!/VERIF_LOCK_TAMPERED/.test(tampered.stdout)) findings.push(`expected VERIF_LOCK_TAMPERED got: ${tampered.stdout}`);

    const relocked = sdd(cloneB, ["check", "--stage", "relock", "--issue", issueB, "--reason", "Merged main and resolved shared test conflict"]);
    if (relocked.status !== 0) findings.push(`relock failed: ${relocked.stdout}`);
    if (!/VERIF_RELOCKED/.test(relocked.stdout)) findings.push("expected VERIF_RELOCKED note");
    const lock = JSON.parse(readRepo(cloneB, `docs/issues/${issueB}/verification-lock.json`));
    if (!lock.relocks?.length) findings.push("relocks history empty");
    if (lock.relocks?.[0]?.reason !== "Merged main and resolved shared test conflict") {
      findings.push("relocks reason mismatch");
    }

    const impl = sdd(cloneB, ["check", "--stage", "impl", "--issue", issueB, "--format", "json"]);
    if (impl.status !== 0) findings.push(`impl after relock: ${impl.stdout}`);
    rewrittenObserved = /VERIF_LOCK_REWRITTEN/.test(impl.stdout);
    findings.push(rewrittenObserved ? "VERIF_LOCK_REWRITTEN: observed (note)" : "VERIF_LOCK_REWRITTEN: not observed");

    if (sdd(cloneB, ["stamp", "--issue", issueB]).status !== 0) findings.push("clone B stamp before close merge failed");
    const closePrep = closeIssueAndMergeToMain(hub, bare, cloneB, branchB, issueB);
    if (!closePrep.pass) findings.push(...closePrep.findings);

    const failFinding = findings.filter((f) => !f.startsWith("VERIF_LOCK_REWRITTEN") && !f.startsWith("git merge main:"));
    return { pass: failFinding.length === 0, findings };
  });
  assert.equal(row.pass, true, row.findings?.join("; "));
});

after(() => {
  flushOperationalRiskReport();
});