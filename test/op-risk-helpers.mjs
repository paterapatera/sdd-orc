import fs from "node:fs";
import path from "node:path";
import {
  buildVerificationLock,
  parseVerificationMarkdown,
  VERIFICATION_LOCK_JSON,
  VERIFICATION_MD,
} from "../src/script/verification.mjs";
import {
  addOrigin,
  bareRemote,
  cloneRepo,
  commitAll,
  git,
  prepareRepo,
  pushOrigin,
  sdd,
  writeVerification,
} from "./helpers.mjs";

export { bareRemote, cloneRepo, addOrigin, pushOrigin, prepareRepo, commitAll, git, sdd };

export function readRepo(dir, rel) {
  return fs.readFileSync(path.join(dir, rel), "utf8");
}

/**
 * Realistic issue shape (proposal, requirements, design) sharing /specs/billing/invoice and REQ-INV-NEW-1.
 */
export function writeCapabilityIssue(dir, issueName, options = {}) {
  const {
    docsDir = "docs",
    testFile = `test/${issueName}.test.js`,
    srcFile = `src/${issueName}.js`,
    reqTitle = "Parallel billing extension",
    outcomeLine = "When the parallel extension runs, the system SHALL record the outcome.",
    processName = "Parallel extension",
    scenarioLabel = "Parallel extension happy path",
    laneTag = "lane",
  } = options;
  const issueDir = path.join(dir, docsDir, "issues", issueName);
  fs.mkdirSync(issueDir, { recursive: true });
  fs.writeFileSync(
    path.join(issueDir, "proposal.md"),
    `# ${issueName}

## Why
- Background: Parallel delivery exercise.
- Affected: Billing
- Outcome: ${reqTitle}

## What Changes
- The system extends invoice handling for a parallel delivery lane.

## Impact
- Type: feat
- Capabilities:
  - Changed: /specs/billing/invoice
- Steering: none
- Decisions: none
- Code: ${srcFile.replace(/^src\//, "src/")}

## Out of Scope
- Unrelated domains
`,
  );
  fs.writeFileSync(
    path.join(issueDir, "requirements.md"),
    `# Requirements

## Context
- Actors: Operator
- Current behavior: baseline invoice flow on main
- Assumptions:
  - Orders can be confirmed.

## Open Questions

# Delta

## Coverage
| capability | spec.md | interfaces.md | data.md | quality.md |
|---|---|---|---|---|
| /specs/billing/invoice | changed | no change: no contract | no change: no persisted data | no change: no quality target |

## /specs/billing/invoice/spec.md

### ADDED
#### REQ-INV-NEW-1: ${reqTitle}
- Process: ${processName} (EO)
${outcomeLine}

##### Scenario: ${scenarioLabel}
- **Given** a confirmed order
- **When** the extension executes
- **Then** the outcome is recorded
`,
  );
  fs.writeFileSync(
    path.join(issueDir, "design.md"),
    `# Design

## Overview
${reqTitle}

## Requirements Traceability
| ID | Components | Test Level |
|---|---|---|
| REQ-INV-NEW-1 | InvoiceService | Integration |

## Components and Interfaces
### InvoiceService
- Location: src/invoice/ (existing)
- Responsibility: Extend invoices for the parallel lane.
- Depends on: none
- Provides: parallelHook()

## Data Model
none

## Error Handling
none

## Testing Strategy
| Test Level | Runs on | Notes |
|---|---|---|
| Integration | Local | Locked file ${testFile} |

## Migration
none
`,
  );
  fs.mkdirSync(path.dirname(path.join(dir, srcFile)), { recursive: true });
  fs.mkdirSync(path.dirname(path.join(dir, testFile)), { recursive: true });
  fs.writeFileSync(path.join(dir, srcFile), "// covers REQ-INV-NEW-1\nexport const lane = true;\n");
  fs.writeFileSync(path.join(dir, testFile), `it('REQ-INV-NEW-1 ${laneTag}', () => {});\n`);
}

export function writeVerificationForIssue(dir, issueName, testFile, extra = {}) {
  writeVerification(dir, issueName, {
    commands: ["node -e \"process.exit(0)\""],
    files: [testFile],
    manual: ["[x] Human sign-off for " + issueName],
    ...extra,
  });
}

/** req → design (files present) → verify lock → impl */
export function runWorkflowThroughImpl(dir, issueName) {
  const findings = [];
  const stamped = sdd(dir, ["stamp", "--issue", issueName]);
  if (stamped.status !== 0) findings.push(`stamp failed: ${stamped.stdout}`);
  const req = sdd(dir, ["check", "--issue", issueName, "--format", "json"]);
  if (req.status !== 0) findings.push(`req check failed status=${req.status}`);
  const verify = sdd(dir, ["check", "--stage", "verify", "--issue", issueName]);
  if (verify.status !== 0) findings.push(`verify failed: ${verify.stdout}`);
  const impl = sdd(dir, ["check", "--stage", "impl", "--issue", issueName, "--format", "json"]);
  if (impl.status !== 0) findings.push(`impl failed: ${impl.stdout}`);
  return {
    pass: req.status === 0 && verify.status === 0 && impl.status === 0,
    findings,
    implStdout: impl.stdout,
  };
}

/**
 * sync-base → merge main → renumber → apply → close; commit and push branch; merge to hub main.
 */
export function closeIssueAndMergeToMain(hub, bare, clone, branch, issueName) {
  const findings = [];
  const sync = sdd(clone, ["sync-base"]);
  if (sync.status !== 0) findings.push(`sync-base: ${sync.stderr || sync.stdout}`);

  const merged = git(["merge", "main", "-m", `merge main into ${branch}`], clone);
  if (merged.status !== 0) findings.push(`git merge main conflict or fail: ${merged.stderr}`);

  if (sdd(clone, ["stamp", "--issue", issueName]).status !== 0) findings.push("stamp before renumber failed");
  const renumber = sdd(clone, ["renumber", "--base", "main"]);
  if (renumber.status !== 0) findings.push(`renumber: ${renumber.stdout}`);

  if (sdd(clone, ["stamp", "--issue", issueName]).status !== 0) findings.push("stamp before apply failed");
  const applied = sdd(clone, ["apply", "--issue", issueName]);
  if (applied.status !== 0) findings.push(`apply: ${applied.stdout}`);

  commitAll(clone, `feat: apply ${issueName}`);
  const closed = sdd(clone, ["check", "--stage", "close", "--issue", issueName]);
  if (closed.status !== 0) findings.push(`close: ${closed.stdout}`);

  commitAll(clone, `chore: close checks ${issueName}`);
  const pushed = pushOrigin(clone, branch);
  if (pushed.status !== 0) findings.push(`push branch: ${pushed.stderr}`);

  git(["checkout", "main"], hub);
  git(["fetch", "origin", branch, "main"], hub);
  const mergeHub = git(["merge", `origin/${branch}`, "-m", `merge ${branch}`], hub);
  if (mergeHub.status !== 0) findings.push(`hub merge ${branch}: ${mergeHub.stderr}`);
  if (git(["status", "--porcelain"], hub).stdout.trim()) commitAll(hub, `merge ${branch} to main`);
  pushOrigin(hub);

  return { pass: findings.length === 0, findings };
}

export function assertLockIsolated(dir, issueA, issueB) {
  const lockA = path.join(dir, "docs/issues", issueA, VERIFICATION_LOCK_JSON);
  const lockB = path.join(dir, "docs/issues", issueB, VERIFICATION_LOCK_JSON);
  if (!fs.existsSync(lockA) || !fs.existsSync(lockB)) return { pass: false, findings: ["missing lock file"] };
  const a = JSON.parse(fs.readFileSync(lockA, "utf8"));
  const b = JSON.parse(fs.readFileSync(lockB, "utf8"));
  const findings = [];
  if (JSON.stringify(a) === JSON.stringify(b)) findings.push("locks are identical (unexpected overwrite)");
  const sharedKeys = Object.keys(a.files || {}).filter((k) => b.files?.[k] && a.files[k] !== b.files[k]);
  // different issues should not share file paths in locks unless same path intentionally locked with different hashes on different branches
  return { pass: findings.length === 0, findings, locks: { a, b, sharedKeys } };
}

export function writeLockedIssueBundle(dir, issueName, testRelPath, verificationText) {
  const issueDir = path.join(dir, "docs/issues", issueName);
  fs.mkdirSync(issueDir, { recursive: true });
  fs.mkdirSync(path.dirname(path.join(dir, testRelPath)), { recursive: true });
  const proposal = `# ${issueName}

## Why
- Background: scale fixture
- Affected: Ops
- Outcome: throughput

## What Changes
- Scale issue ${issueName}

## Impact
- Type: chore
- Capabilities:
  - Changed: /specs/billing/invoice
- Steering: none
- Decisions: none
- Code: src/scale.js

## Out of Scope
- none
`;
  const requirements = `# Requirements

## Context
- Actors: CI
- Current behavior: none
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
#### REQ-INV-NEW-1: Scale throughput requirement
- Process: Scale batch (EO)
When the scale batch runs, the system SHALL complete the throughput check.

##### Scenario: scale batch
- **Given** state
- **When** run
- **Then** ok
`;
  fs.writeFileSync(path.join(issueDir, "proposal.md"), proposal);
  fs.writeFileSync(path.join(issueDir, "requirements.md"), requirements);
  fs.writeFileSync(path.join(issueDir, "design.md"), `# Design

## Requirements Traceability
| ID | Components | Test Level |
|---|---|---|
| REQ-INV-NEW-1 | Scale | Unit |

## Testing Strategy
| Test Level | Runs on | Notes |
|---|---|---|
| Unit | Local | locked scale test |
`);
  if (!fs.existsSync(path.join(dir, testRelPath))) {
    fs.writeFileSync(path.join(dir, testRelPath), "it('REQ-INV-NEW-1 scale', () => {});\n");
  }
  fs.writeFileSync(path.join(issueDir, VERIFICATION_MD), verificationText);
  const parsed = parseVerificationMarkdown(verificationText);
  const lock = buildVerificationLock(dir, parsed, verificationText);
  fs.writeFileSync(path.join(issueDir, VERIFICATION_LOCK_JSON), `${JSON.stringify(lock, null, 2)}\n`);
}

export function seedBillingOnMain(hub) {
  const dir = hub;
  const issue = "bootstrap-billing";
  const issueDir = path.join(dir, "docs/issues", issue);
  fs.mkdirSync(issueDir, { recursive: true });
  fs.writeFileSync(
    path.join(issueDir, "proposal.md"),
    `# bootstrap

## Why
- Background: seed
- Affected: all
- Outcome: billing domain

## What Changes
- Billing domain

## Impact
- Type: feat
- Capabilities:
  - New: /specs/billing/invoice (new domain: billing)
- Steering: none
- Decisions: none
- Code: src/invoice

## Out of Scope
- none
`,
  );
  fs.writeFileSync(
    path.join(issueDir, "requirements.md"),
    `# Requirements

## Context
- Actors: Customer
- Current behavior: none
- Assumptions:
  - Orders exist.

## Open Questions

# Delta

## Coverage
| capability | spec.md | interfaces.md | data.md | quality.md |
|---|---|---|---|---|
| /specs/billing/invoice | changed | no change: no contract | no change: no persisted data | no change: no quality target |

## New domain: /specs/billing

- title: Billing
- description: Bills confirmed orders.

## New capability: /specs/billing/invoice

- Code: INV
- title: Invoice
- description: Base invoices.
- tags: [billing]

## /specs/billing/invoice/spec.md

### SECTIONS
#### Purpose
Invoices.

#### Scope
- In: confirmed orders
- Out: payments

### ADDED
#### REQ-INV-NEW-1: Seed invoice capability
- Process: Seed invoice (EO)
When an order is confirmed, the system SHALL issue an invoice.

##### Scenario: Seed
- **Given** order
- **When** confirm
- **Then** invoice
`,
  );
  fs.writeFileSync(
    path.join(issueDir, "design.md"),
    `# Design

## Overview
Seed billing on main.

## Requirements Traceability
| ID | Components | Test Level |
|---|---|---|
| REQ-INV-NEW-1 | InvoiceService | Integration |

## Components and Interfaces
### InvoiceService
- Location: src/invoice/
- Responsibility: Seed invoices.
- Depends on: none
- Provides: seed()

## Data Model
none

## Error Handling
none

## Testing Strategy
| Test Level | Runs on | Notes |
|---|---|---|
| Integration | Local | bootstrap test |

## Migration
none
`,
  );
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/invoice.js"), "// REQ-INV-NEW-1\nexport const seeded = true;\n");
  fs.writeFileSync(path.join(dir, "test/bootstrap.test.js"), "it('REQ-INV-NEW-1', () => {});\n");
  writeVerificationForIssue(dir, issue, "test/bootstrap.test.js");
  commitAll(dir, "docs: seed");
  if (sdd(dir, ["stamp", "--issue", issue]).status !== 0) throw new Error("seed stamp failed");
  if (sdd(dir, ["check", "--stage", "verify", "--issue", issue]).status !== 0) throw new Error("seed verify failed");
  if (sdd(dir, ["apply", "--issue", issue]).status !== 0) throw new Error("seed apply failed");
  commitAll(dir, "feat: seed billing REQ-INV-1 on main");
}