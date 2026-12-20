import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { headingNodes, parseDeltaMarkdown, shallProblem } from "../src/script/delta.mjs";
import { intentApproved, isQuickIssue, proposalCustomerPrototype } from "../src/script/util.mjs";
import { CHARACTERISTICS, CLASSIFICATIONS, DIRECTIONS, KINDS, VERIFICATIONS } from "../src/script/util.mjs";
import { appendInvoiceTestIds, cliPath, commitAll, git, initRepo, run, sdd, tempRepo, writeInvoiceIssue, writeSteering, writeVerification } from "./helpers.mjs";

function read(dir, rel) {
  return fs.readFileSync(path.join(dir, rel), "utf8");
}

function prepare(dir) {
  assert.equal(initRepo(dir).status, 0);
  writeSteering(dir);
  assert.equal(sdd(dir, ["index"]).status, 0);
  commitAll(dir, "chore: skeleton");
}

test("intentApproved and proposalCustomerPrototype edge cases", () => {
  assert.equal(intentApproved(""), false);
  assert.equal(intentApproved("## Status\nnot approved\n"), false);
  assert.equal(intentApproved("## Status\npending — customer has not approved yet\n"), false);
  assert.equal(intentApproved("## Status\napproved — 2026-01-01\n"), true);
  assert.equal(intentApproved("## Status: approved\n"), true);
  assert.equal(intentApproved("## Status: draft\n\napproved on next line\n"), false);
  assert.equal(intentApproved("## Status\napproved-pending\n"), false);
  assert.equal(intentApproved("## Status\r\n\r\napproved — 2026-03-01\r\n"), true);
  assert.equal(proposalCustomerPrototype("- Customer prototype: `needed`\n"), "needed");
  assert.equal(proposalCustomerPrototype("- **Customer prototype:** **needed**\n"), "needed");
  assert.equal(proposalCustomerPrototype("* Customer prototype: needed.\n"), "needed");
  assert.equal(proposalCustomerPrototype("- Customer prototype: needed - UX still unclear\n"), "needed");
});

test("CRLF approved intent.md routes past prototype in status", () => {
  const dir = tempRepo();
  prepare(dir);
  const issue = path.join(dir, "docs/issues/crlf-proto");
  fs.mkdirSync(issue, { recursive: true });
  fs.writeFileSync(path.join(issue, "proposal.md"), `# X

## Why
- a

## What Changes
- b

## Impact
- Type: feat
- Capabilities: New /specs/x/y
- Steering: none
- Decisions: none
- Code: x
- Customer prototype: needed

## Out of Scope
- z
`);
  commitAll(dir, "docs: crlf proto issue");
  git(["checkout", "-b", "crlf-proto"], dir);
  assert.match(sdd(dir, ["status"]).stdout, /prototype -> \/sdd-proto/);
  fs.writeFileSync(path.join(issue, "intent.md"), "## Status\r\n\r\napproved — 2026-03-01\r\n");
  assert.match(sdd(dir, ["status"]).stdout, /proposal -> \/sdd-req/);
  assert.match(sdd(dir, ["next"]).stdout, /\/sdd-req:/);
});

test("init with ja lang keeps English Lessons text in knowledge indexes", () => {
  const dir = tempRepo();
  assert.equal(initRepo(dir, ["--lang", "ja"]).status, 0);
  writeSteering(dir);
  assert.equal(sdd(dir, ["index"]).status, 0);
  assert.match(read(dir, "docs/knowledge/lessons/index.md"), /What went wrong in past work/);
  const rootBefore = read(dir, "docs/knowledge/index.md");
  assert.match(rootBefore, /What went wrong in past work/);
  assert.equal(sdd(dir, ["check", "--scope", "setup"]).status, 0);
  assert.equal(read(dir, "docs/knowledge/index.md"), rootBefore);
});

test("init, update, and migrate install one shared script", () => {
  const dir = tempRepo();
  const created = initRepo(dir, ["--skills-dir", ".agents", "--skills-dir", ".claude", "--lang", "ja", "--runtime", "bun"]);
  assert.equal(created.status, 0, created.stderr + created.stdout);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  assert.equal(config.version, "1.5.0");
  assert.equal(config.formatVersion, 1);
  assert.equal(config.lang, "ja");
  assert.deepEqual(config.skillsDir, [".agents", ".claude"]);
  assert.equal(fs.existsSync(path.join(dir, ".agents/skills/sdd-scripts/sdd.mjs")), true);
  assert.equal(fs.existsSync(path.join(dir, ".claude/skills/sdd-scripts/sdd.mjs")), false);
  assert.equal(fs.existsSync(path.join(dir, "docs/knowledge/steering")), false);
  assert.match(read(dir, "docs/knowledge/index.md"), /okf_version: "0\.2"/);
  assert.match(read(dir, "docs/knowledge/specs/index.md"), /仕様/);
  const skill = read(dir, ".agents/skills/sdd-init/SKILL.md");
  assert.match(skill, /bun \.agents\/skills\/sdd-scripts\/sdd\.mjs check --scope setup/);
  assert.doesNotMatch(skill, /__SDD_/);
  assert.match(read(dir, ".claude/skills/sdd-close/SKILL.md"), /bun \.agents\/skills\/sdd-scripts\/sdd\.mjs/);
  assert.equal(fs.existsSync(path.join(dir, ".agents/skills/sdd-lessons/SKILL.md")), true);
  assert.match(read(dir, ".agents/skills/sdd-close/SKILL.md"), /Record these lesson entries/i);
  assert.match(read(dir, ".agents/skills/sdd-close/SKILL.md"), /fp --issue <feature> --format json/);
  assert.match(read(dir, ".agents/skills/sdd-close/SKILL.md"), /Function points section differs/);
  assert.doesNotMatch(read(dir, ".agents/skills/sdd-close/SKILL.md"), /compare-close/);
  assert.equal(fs.existsSync(path.join(dir, ".agents/skills/sdd-proto/SKILL.md")), true);
  assert.equal(fs.existsSync(path.join(dir, ".agents/skills/sdd-proto/example-intent.md")), true);
  assert.equal(fs.existsSync(path.join(dir, ".agents/skills/sdd-pr/SKILL.md")), true);
  assert.match(read(dir, ".agents/skills/sdd-pr/SKILL.md"), /sync-base/);
  assert.match(read(dir, ".agents/skills/sdd-pr/SKILL.md"), /check --issue <feature>/);
  assert.match(read(dir, ".agents/skills/sdd-pr/SKILL.md"), /fp --issue <feature> --format json/);
  assert.match(read(dir, ".agents/skills/sdd-pr/SKILL.md"), /not counted.*quick issues/i);
  assert.match(read(dir, ".agents/skills/sdd-pr/SKILL.md"), /summary\.itemCounts\.NFR/);
  assert.doesNotMatch(read(dir, ".agents/skills/sdd-pr/SKILL.md"), /ready-to-send agent chat line/i);
  assert.match(read(dir, ".agents/skills/sdd-impl/SKILL.md"), /Do not run \*\*`\/sdd-pr`\*\* unless the user agrees/);
  assert.match(read(dir, ".agents/skills/sdd-quick/SKILL.md"), /Do not run \*\*`\/sdd-pr`\*\* unless the user agrees/);
  assert.doesNotMatch(read(dir, ".agents/skills/sdd-close/SKILL.md"), /ready-to-send agent chat line/i);
  assert.match(read(dir, ".agents/skills/sdd-lessons/SKILL.md"), /check --scope knowledge/);
  assert.match(read(dir, ".agents/skills/sdd-lessons/SKILL.md"), /A 未判断の候補/);
  assert.match(read(dir, ".agents/skills/sdd-lessons/SKILL.md"), /Target unchanged/);
  assert.match(read(dir, ".agents/skills/sdd-lessons/SKILL.md"), /team-process/);
  assert.match(read(dir, ".agents/skills/sdd-lessons/SKILL.md"), /prefer `config-or-code`/i);
  assert.match(read(dir, ".agents/skills/sdd-lessons/SKILL.md"), /group \*\*D\*\*/);
  assert.match(read(dir, ".agents/skills/sdd-close/SKILL.md"), /team-process/);
  assert.match(read(dir, ".agents/skills/sdd-close/SKILL.md"), /Prefer \*\*`config-or-code`\*\* over \*\*`steering`\*\*/);
  assert.match(read(dir, ".agents/skills/sdd-scripts/sdd.mjs"), /^#!\/usr\/bin\/env node/);
  assert.doesNotMatch(read(dir, ".agents/skills/sdd-scripts/sdd.mjs"), /from "\.\/|from '\.\//);
  assert.equal(fs.existsSync(path.join(dir, ".agents/skills/sdd-brownfield")), false);

  const setup = sdd(dir, ["check", "--scope", "setup"]);
  assert.equal(setup.status, 1);
  assert.match(setup.stdout, /SETUP_STEERING_MISSING/);
  assert.equal(initRepo(dir, ["--skills-dir", ".agents", "--skills-dir", ".claude", "--lang", "ja", "--runtime", "bun"]).status, 0);
  const changed = initRepo(dir, ["--lang", "en"]);
  assert.equal(changed.status, 2);
  assert.match(changed.stderr, /--force/);
  fs.writeFileSync(path.join(dir, "docs/knowledge/README.md"), "# notes\n");
  const stray = initRepo(dir, ["--force", "--lang", "en"]);
  assert.equal(stray.status, 2);
  assert.match(stray.stderr, /dedicated --docs-dir/);
  fs.rmSync(path.join(dir, "docs/knowledge/README.md"));

  fs.writeFileSync(path.join(dir, "docs/knowledge/specs/billing.md"), "keep\n");
  const updated = run([cliPath, "update"], dir);
  assert.equal(updated.status, 0, updated.stderr);
  assert.equal(read(dir, "docs/knowledge/specs/billing.md"), "keep\n");
  const migrated = run([cliPath, "migrate"], dir);
  assert.equal(migrated.status, 0);
  assert.match(migrated.stdout, /Nothing to convert/);
  config.formatVersion = 0;
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  const needsMigrate = run([cliPath, "update"], dir);
  assert.equal(needsMigrate.status, 2);
  assert.match(needsMigrate.stdout, /migrate is required/);
  assert.equal(JSON.parse(read(dir, "sdd.config.json")).formatVersion, 0);
});

test("index regenerates descriptions and setup passes after steering", () => {
  const dir = tempRepo();
  prepare(dir);
  const setup = sdd(dir, ["check", "--scope", "setup", "--format", "json"]);
  assert.equal(setup.status, 0, setup.stdout);
  assert.equal(JSON.parse(setup.stdout).ok, true);
  assert.match(read(dir, "docs/knowledge/index.md"), /\/steering\//);
  assert.match(read(dir, "docs/knowledge/steering/index.md"), /# product/);
  const version = sdd(dir, ["check"]);
  assert.equal(version.status, 0, version.stdout);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  config.formatVersion = 9;
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  const mismatch = sdd(dir, ["check", "--scope", "setup"]);
  assert.equal(mismatch.status, 2);
  assert.match(mismatch.stdout, /FORMAT_VERSION/);
});

test("apply adds one invoice requirement and replaces provisional ids", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: proposal");
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    manual: ["[x] Confirm invoice on screen"],
  });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  const applied = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.equal(applied.status, 0, applied.stdout);
  const spec = read(dir, "docs/knowledge/specs/billing/invoice/spec.md");
  assert.match(spec, /### REQ-INV-1: Issue invoice on confirmation/);
  assert.match(spec, /SHALL issue an invoice/);
  assert.match(spec, /Code: INV/);
  assert.doesNotMatch(spec, /NEW/);
  assert.match(read(dir, "docs/knowledge/specs/log.md"), /\*\*Added\*\*: REQ-INV-1/);
  assert.match(read(dir, "docs/knowledge/specs/billing/index.md"), /\/specs\/billing\/invoice\//);
  assert.match(read(dir, "src/invoice.js"), /REQ-INV-1/);
  assert.doesNotMatch(read(dir, "src/invoice.js"), /NEW/);
  const again = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.equal(again.status, 0, again.stdout);
  const closed = sdd(dir, ["check", "--stage", "close", "--issue", "invoice-reissue"]);
  assert.equal(closed.status, 0, closed.stdout);
});

test("a consumed interface may use a provisional id without recording a former code", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  const requirements = path.join(dir, "docs/issues/invoice-reissue/requirements.md");
  let text = fs.readFileSync(requirements, "utf8");
  text = text.replace(
    "| /specs/billing/invoice | changed | no change: no contract |",
    "| /specs/billing/invoice | changed | changed |",
  ).replace(
    "\n## New domain: /specs/billing",
    "\n| /specs/billing/receipt | changed | changed | no change: no persisted data | no change: no quality target |\n\n## New domain: /specs/billing",
  ).replace("\n## /specs/billing/invoice/spec.md", `
## New capability: /specs/billing/receipt

- Code: RCPT
- title: Receipt
- description: Sends receipts for invoices.
- tags: [billing]

## /specs/billing/invoice/interfaces.md

### METADATA
- title: Invoice screen
- description: Invoice view contract.
- tags: [billing]

### SECTIONS
#### Purpose
Show issued invoices.

### ADDED
#### IF-INV-NEW-1: Show invoice
- Kind: UI
- Direction: Provided
- Counterpart: Receipt
- Compatibility: compatible

The system SHALL show an issued invoice.

## /specs/billing/invoice/spec.md`);
  fs.writeFileSync(requirements, `${text}
## /specs/billing/receipt/interfaces.md

### METADATA
- title: Receipt uses invoices
- description: Receipt reads invoices.
- tags: [billing]

### SECTIONS
#### Purpose
Read invoices for receipts.

### ADDED
#### IF-RCPT-NEW-1: Read invoice
- Direction: Consumed
- Uses: IF-INV-NEW-1

## /specs/billing/receipt/spec.md

### SECTIONS
#### Purpose
Receipts confirm payment.

#### Scope
- In: receipts
- Out: refunds

### ADDED
#### REQ-RCPT-NEW-1: Send receipt
- Process: Send receipt (EO)
When an invoice is paid, the system SHALL send a receipt.

##### Scenario: Paid
- **Given** an issued invoice
- **When** the invoice is paid
- **Then** a receipt is sent
`);
  const design = read(dir, "docs/issues/invoice-reissue/design.md");
  fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/design.md"), design.replace(
    "| REQ-INV-NEW-1 | InvoiceService | Integration |",
    "| REQ-INV-NEW-1 | InvoiceService | Integration |\n| IF-INV-NEW-1 | InvoiceService | Contract |\n| IF-RCPT-NEW-1 | InvoiceService | Contract |\n| REQ-RCPT-NEW-1 | InvoiceService | Unit |",
  ));
  appendInvoiceTestIds(dir, ["IF-INV-NEW-1", "IF-RCPT-NEW-1", "REQ-RCPT-NEW-1"]);
  commitAll(dir, "docs: proposal");
  const checked = sdd(dir, ["check", "--issue", "invoice-reissue"]);
  assert.equal(checked.status, 0, checked.stdout);
  const applied = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.equal(applied.status, 0, applied.stdout);
  assert.match(read(dir, "docs/knowledge/specs/billing/receipt/interfaces.md"), /Uses: IF-INV-1/);
  assert.doesNotMatch(read(dir, "docs/knowledge/specs/billing/receipt/spec.md"), /Former codes/);
});

test("stamp records base and apply refuses a stale replacement", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: proposal");
  assert.equal(sdd(dir, ["apply", "--issue", "invoice-reissue"]).status, 0);
  const requirements = path.join(dir, "docs/issues/invoice-reissue/requirements.md");
  fs.appendFileSync(requirements, `
### MODIFIED
#### REQ-INV-1: Issue invoice on confirmation
- change: Record the invoice number.
- Process: Issue invoice (EO)
When an order is confirmed, the system SHALL issue a numbered invoice.

##### Scenario: Issue on confirmation
- **Given** a confirmed order
- **When** the confirmation is recorded
- **Then** a numbered invoice is issued
`);
  const design = read(dir, "docs/issues/invoice-reissue/design.md");
  fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/design.md"), design.replace("| REQ-INV-NEW-1 |", "| REQ-INV-1 |"));
  appendInvoiceTestIds(dir, ["REQ-INV-1"]);
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), read(dir, "test/invoice.test.js").replaceAll("REQ-INV-NEW-1", "REQ-INV-1"));
  assert.equal(sdd(dir, ["stamp", "--issue", "invoice-reissue"]).status, 0);
  assert.match(read(dir, "docs/issues/invoice-reissue/requirements.md"), /- base: [0-9a-f]{12}/);
  const specPath = path.join(dir, "docs/knowledge/specs/billing/invoice/spec.md");
  const original = fs.readFileSync(specPath, "utf8");
  fs.writeFileSync(specPath, original.replace("issue an invoice", "issue a draft invoice"));
  const rejected = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stdout, /BASE_MISMATCH/);
  assert.match(rejected.stdout, /draft invoice/);
  assert.match(rejected.stdout, /numbered invoice/);
  assert.match(fs.readFileSync(specPath, "utf8"), /draft invoice/);
});

test("contracts, removal, and empty requirements are checked", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: proposal");
  assert.equal(sdd(dir, ["apply", "--issue", "invoice-reissue"]).status, 0);
  fs.mkdirSync(path.join(dir, "api"), { recursive: true });
  fs.writeFileSync(path.join(dir, "api/openapi.yaml"), "openapi: 3.0.0\n");
  commitAll(dir, "chore: api");
  const requirements = path.join(dir, "docs/issues/invoice-reissue/requirements.md");
  fs.appendFileSync(requirements, `
## /specs/billing/invoice/interfaces.md

### METADATA
- title: Invoice API
- description: Invoice issue contract.
- tags: [billing]

### SECTIONS
#### Purpose
Expose invoice issue.

### ADDED
#### IF-INV-NEW-1: Issue invoice
- Kind: REST API
- Direction: Provided
- Counterpart: External: Billing desk
- Source: \`api/openapi.yaml#/paths/~1invoices/post\`
- Compatibility: Backward compatible changes only

The system SHALL accept an order id and return an invoice id.

## /specs/billing/invoice/data.md

### METADATA
- title: Invoice record
- description: Persisted invoice.
- tags: [billing]

### SECTIONS
#### Purpose
Store issued invoices.

### ADDED
#### DATA-INV-NEW-1: Invoice
- Classification: Confidential
- Retention: 7 years

The system SHALL persist an invoice.

| Element | Type | Required | Constraints | Description |
|---|---|---|---|---|
| invoiceId | string | yes | unique | Identifier |

## /specs/billing/invoice/quality.md

### METADATA
- title: Invoice quality
- description: Invoice latency.
- tags: [billing]

### SECTIONS
#### Purpose
Bound invoice latency.

### ADDED
#### NFR-INV-NEW-1: Invoice latency
- Characteristic: Performance efficiency
- Measure: p95 latency
- Target: <= 200 ms
- Condition: 50 rps
- Verification: Test

The system SHALL answer within 200 ms at p95.
`);
  let text = fs.readFileSync(requirements, "utf8");
  text = text.replace("no change: no contract", "changed").replace("no change: no persisted data", "changed").replace("no change: no quality target", "changed");
  fs.writeFileSync(requirements, text);
  for (const id of ["IF-INV-NEW-1", "DATA-INV-NEW-1", "NFR-INV-NEW-1"]) {
    const design = read(dir, "docs/issues/invoice-reissue/design.md");
    fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/design.md"), design.replace("| REQ-INV-NEW-1 | InvoiceService | Integration |", `| REQ-INV-NEW-1 | InvoiceService | Integration |\n| ${id} | InvoiceService | Contract |`));
    appendInvoiceTestIds(dir, [id]);
  }
  const applied = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.equal(applied.status, 0, applied.stdout);
  assert.match(read(dir, "docs/knowledge/specs/billing/invoice/interfaces.md"), /IF-INV-1/);
  assert.match(read(dir, "docs/knowledge/specs/billing/invoice/data.md"), /DATA-INV-1/);
  assert.match(read(dir, "docs/knowledge/specs/billing/invoice/quality.md"), /NFR-INV-1/);

  let removal = fs.readFileSync(requirements, "utf8");
  removal = removal.replace(
    "- **Then** an invoice is issued\n",
    "- **Then** an invoice is issued\n\n### REMOVED\n#### REQ-INV-1\n- reason: Replaced by manual approval.\n",
  );
  fs.writeFileSync(requirements, removal);
  const design = read(dir, "docs/issues/invoice-reissue/design.md");
  fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/design.md"), design.replace(
    "| REQ-INV-NEW-1 | InvoiceService | Integration |",
    "| REQ-INV-NEW-1 | InvoiceService | Integration |\n| REQ-INV-1 | InvoiceService | Integration |",
  ));
  appendInvoiceTestIds(dir, ["REQ-INV-1"]);
  const removed = sdd(dir, ["stamp", "--issue", "invoice-reissue"]);
  assert.equal(removed.status, 0, removed.stdout);
  const failed = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.equal(failed.status, 1, failed.stdout);
  assert.match(failed.stdout, /REQ_EMPTY/);
  assert.match(read(dir, "docs/knowledge/specs/billing/invoice/spec.md"), /REQ-INV-1/);
});

test("structure operations move, split, and record former codes", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  const requirements = path.join(dir, "docs/issues/invoice-reissue/requirements.md");
  fs.appendFileSync(requirements, `
### ADDED
#### REQ-INV-NEW-2: Void an invoice
- Process: Void invoice (EI)
When a clerk voids an invoice, the system SHALL mark that invoice void.

##### Scenario: Void
- **Given** an issued invoice
- **When** the clerk voids it
- **Then** the invoice is void
`);
  const design = read(dir, "docs/issues/invoice-reissue/design.md");
  fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/design.md"), design.replace("| REQ-INV-NEW-1 | InvoiceService | Integration |", "| REQ-INV-NEW-1 | InvoiceService | Integration |\n| REQ-INV-NEW-2 | InvoiceService | Unit |"));
  appendInvoiceTestIds(dir, ["REQ-INV-NEW-2"]);
  commitAll(dir, "docs: proposal");
  const first = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.equal(first.status, 0, first.stdout);
  fs.writeFileSync(requirements, `# Requirements

## Context
- Actors: Clerk
- Current behavior: REQ-INV-1 and REQ-INV-2
- Assumptions:
  - Voids become adjustments.

## Open Questions

# Delta

## Coverage
| capability | spec.md | interfaces.md | data.md | quality.md |
|---|---|---|---|---|
| /specs/finance/invoice | no change: moved | no change: no contract | no change: no data | no change: no quality |
| /specs/finance/adjustment | changed | no change: no contract | no change: no data | no change: no quality |

## Structure

### MOVED
- from: /specs/billing/invoice
  to: /specs/finance/invoice

### SPLIT
- from: /specs/finance/invoice
  into:
    - to: /specs/finance/adjustment
      ids: [REQ-INV-2]

## New domain: /specs/finance

- title: Finance
- description: Finance capabilities.

## New capability: /specs/finance/adjustment

- Code: ADJ
- title: Adjustment
- description: Adjusts invoices.
- tags: [billing]

## /specs/finance/adjustment/spec.md

### SECTIONS
#### Purpose
Adjustments group voids.

#### Scope
- In: voids
- Out: refunds
`);
  fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/design.md"), `# Design

## Overview
Move invoices and split voids.

## Requirements Traceability
none

## Components and Interfaces
### InvoiceService
- Location: src/invoice/ (modified)
- Responsibility: Issue invoices.
- Depends on: none
- Provides: issue(orderId)

## Data Model
none

## Error Handling
none

## Testing Strategy
Run the full existing test suite to confirm behavior is unchanged.

## Migration
none
`);
  const moved = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.equal(moved.status, 0, moved.stdout);
  assert.match(read(dir, "docs/knowledge/specs/finance/adjustment/spec.md"), /REQ-INV-2/);
  assert.match(read(dir, "docs/knowledge/specs/finance/adjustment/spec.md"), /Former codes: INV/);
  assert.match(read(dir, "docs/knowledge/specs/finance/invoice/spec.md"), /REQ-INV-1/);
  assert.doesNotMatch(read(dir, "docs/knowledge/specs/finance/invoice/spec.md"), /REQ-INV-2/);
  assert.match(read(dir, "docs/knowledge/specs/log.md"), /\*\*Moved\*\*/);
  assert.match(read(dir, "docs/knowledge/specs/log.md"), /\*\*Split\*\*/);
});

test("ADR apply supersedes, amends metadata, and rejects outcome edits", () => {
  const dir = tempRepo();
  prepare(dir);
  const issue = path.join(dir, "docs/issues/choose-mail");
  fs.mkdirSync(issue, { recursive: true });
  fs.writeFileSync(path.join(issue, "proposal.md"), `# Choose mail

## Why
- Background: Mail has no provider.
- Affected: Customers
- Outcome: One provider is chosen.

## What Changes
- Transactional mail uses one provider.

## Impact
- Type: docs
- Capabilities: none
- Steering: /steering/tech.md - Stack
- Decisions: Candidate - mail provider
- Code: none

## Out of Scope
- SMS
`);
  fs.writeFileSync(path.join(issue, "requirements.md"), `# Requirements

## Context
- Actors: Customer
- Current behavior: none
- Assumptions:
  - Specs do not change.

## Open Questions

# Delta

## Coverage
none
`);
  fs.writeFileSync(path.join(issue, "research.md"), `# Research

## Questions
- RQ1: Which provider fits?

## Findings
### RQ1
- Provider A supports suppression. (source: https://example.com, accessed 2026-10-26)

## Options
### D1: Mail provider
- Drivers: cost
- Related: RQ1

| Option | Pros | Cons |
|---|---|---|
| Provider A | suppression | price |

## Conclusions
- D1: Provider A -> ADR-NEW-1

# Delta

## ADDED
### ADR-NEW-1: Use Provider A for transactional email
- description: Provider A sends transactional email.
- tags: [mail]

#### Context and Problem Statement
Mail needs a provider.

#### Decision Drivers
- Deliverability

#### Considered Options
- Provider A

#### Decision Outcome
Use Provider A.

##### Consequences
- Vendor lock-in is accepted.

#### Related
- Provider A
`);
  fs.writeFileSync(path.join(issue, "design.md"), `# Design

## Overview
Use Provider A (D1).

## Requirements Traceability
none

## Components and Interfaces
### MailClient
- Location: src/mail/ (new)
- Responsibility: Send mail.
- Depends on: Provider A
- Provides: send()

## Data Model
none

## Error Handling
none

## Testing Strategy
Run the full existing test suite to confirm behavior is unchanged.

| Test Level | Runs on | Notes |
|---|---|---|
| Unit | Local | existing tests |

## Migration
none
`);
  commitAll(dir, "docs: mail");
  const applied = sdd(dir, ["apply", "--issue", "choose-mail"]);
  assert.equal(applied.status, 0, applied.stdout);
  const adr = fs.readdirSync(path.join(dir, "docs/knowledge/decision")).find((name) => name.startsWith("1-"));
  assert.match(read(dir, `docs/knowledge/decision/${adr}`), /Status\nAccepted/);
  assert.match(read(dir, "docs/knowledge/decision/index.md"), /# mail/);
  fs.appendFileSync(path.join(issue, "research.md"), `
## SUPERSEDED
### ADR-1 -> ADR-NEW-2

## ADDED
### ADR-NEW-2: Use Provider B for transactional email
- description: Provider B replaces Provider A.
- tags: [mail]

#### Context and Problem Statement
Provider A is withdrawn.

#### Decision Drivers
- Availability

#### Considered Options
- Provider B

#### Decision Outcome
Use Provider B.

#### Related
- Provider B

## AMENDED
### ADR-1
#### Decision Outcome
Use neither provider.
`);
  let research = read(dir, "docs/issues/choose-mail/research.md");
  research = research.replace("D1: Provider A -> ADR-NEW-1", "D1: Provider A -> ADR-NEW-1\n- D2: Replacement -> ADR-NEW-2");
  research = research.replace("### D1: Mail provider", "### D1: Mail provider\n### D2: Replacement");
  fs.writeFileSync(path.join(dir, "docs/issues/choose-mail/research.md"), research);
  const amended = sdd(dir, ["apply", "--issue", "choose-mail"]);
  assert.equal(amended.status, 1, amended.stdout);
  assert.match(amended.stdout, /AMENDED_SCOPE/);
  research = read(dir, "docs/issues/choose-mail/research.md").replace("#### Decision Outcome\nUse neither provider.\n", "- title: Use Provider A for transactional email\n");
  fs.writeFileSync(path.join(dir, "docs/issues/choose-mail/research.md"), research);
  const superseded = sdd(dir, ["apply", "--issue", "choose-mail"]);
  assert.equal(superseded.status, 0, superseded.stdout);
  assert.match(read(dir, `docs/knowledge/decision/${adr}`), /Superseded by ADR-2/);
});

test("renumber changes only the duplicate id added on this branch", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: proposal");
  assert.equal(sdd(dir, ["apply", "--issue", "invoice-reissue"]).status, 0, sdd(dir, ["apply", "--issue", "invoice-reissue"]).stdout);
  commitAll(dir, "docs: invoice");
  const spec = path.join(dir, "docs/knowledge/specs/billing/invoice/spec.md");
  const baseSpec = read(dir, "docs/knowledge/specs/billing/invoice/spec.md");
  const featureBlock = "### REQ-INV-2: Feature copy\nWhen a clerk reprints an invoice, the system SHALL reprint it.\n\n#### Scenario: Reprint\n- **Given** an invoice\n- **When** the clerk reprints it\n- **Then** a copy is issued\n";
  const mainBlock = "### REQ-INV-2: Main copy\nWhen the system archives an invoice, the system SHALL archive it.\n\n#### Scenario: Archive\n- **Given** an invoice\n- **When** the archive job runs\n- **Then** the invoice is archived\n";
  git(["checkout", "-b", "other-invoice"], dir);
  fs.writeFileSync(spec, `${baseSpec.trim()}\n\n${featureBlock}`);
  fs.writeFileSync(path.join(dir, "src/extra.js"), "// added REQ-INV-2\n");
  commitAll(dir, "feat: feature copy");
  git(["checkout", "main"], dir);
  fs.writeFileSync(spec, `${baseSpec.trim()}\n\n${mainBlock}`);
  commitAll(dir, "feat: main copy");
  git(["checkout", "other-invoice"], dir);
  fs.writeFileSync(spec, `${baseSpec.trim()}\n\n${featureBlock}\n${mainBlock}`);
  const numbered = sdd(dir, ["renumber", "--base", "main"]);
  assert.equal(numbered.status, 0, numbered.stdout + numbered.stderr);
  const after = read(dir, "docs/knowledge/specs/billing/invoice/spec.md");
  assert.match(after, /### REQ-INV-2: Main copy/);
  assert.match(after, /### REQ-INV-3: Feature copy/);
  assert.match(read(dir, "src/extra.js"), /REQ-INV-3/);
  assert.match(read(dir, "docs/knowledge/specs/log.md"), /REQ-INV-1/);
  assert.doesNotMatch(read(dir, "docs/knowledge/specs/log.md"), /REQ-INV-3/);
  assert.doesNotMatch(after, /\u0000/);
});

test("issue checks cover traceability, research, ears, and close", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  const broken = sdd(dir, ["check", "--issue", "invoice-reissue"]);
  assert.equal(broken.status, 0, broken.stdout);
  fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/task.md"), "# Tasks\n");
  const obsolete = sdd(dir, ["check", "--issue", "invoice-reissue"]);
  assert.match(obsolete.stdout, /ISSUE_TASK_OBSOLETE/);
  fs.unlinkSync(path.join(dir, "docs/issues/invoice-reissue/task.md"));
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    manual: ["[ ] Screen check"],
  });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  const close = sdd(dir, ["check", "--stage", "close", "--issue", "invoice-reissue"]);
  assert.match(close.stdout, /CLOSE_MANUAL/);
  fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/requirements.md"), read(dir, "docs/issues/invoice-reissue/requirements.md").replace("SHALL", "should"));
  const ears = sdd(dir, ["check", "--issue", "invoice-reissue"]);
  assert.match(ears.stdout, /EARS_SHALL/);
});

test("ja obligations accept any verb form and ignore quoted text", () => {
  const accepted = [
    "利用者が保存したとき、システムは記録を保存しなければならない。",
    "認証済み利用者がダッシュボードを開いたとき、アプリケーションはタイトルを示さなければならない。",
    "登録に成功したとき、アプリケーションはダッシュボードを開かなければならない。",
    "資格が一致しない場合、アプリケーションはダッシュボードを開かないままにしなければならない。",
    "利用者が設定を開いたとき、システムは「入力しなければならない」という案内を消さなければならない。",
    "利用者が設定を開いたとき、システムは『保存しなければならない』という見出しを消さなければならない。",
    "利用者が設定を開いたとき、システムは `しなければならない` を文字のまま示さなければならない。",
    "利用者が一覧を開いたとき、システムは新しい順に並べなければならない",
    "利用者が一覧を開いたとき、システムは新しい順に並べなければならない。並びの基準は保存時刻である。",
  ];
  for (const sentence of accepted) assert.equal(shallProblem(sentence, "ja"), "", sentence);
  const rejected = [
    "利用者が保存したとき、システムは記録を保存する。",
    "利用者が保存したとき、システムは記録を保存する必要がある。",
    "利用者が保存したとき、システムは記録を保存しなければならず、通知を送らなければならない。",
    "利用者が保存したとき、システムは記録を保存しなければならない。システムは通知を送らなければならない。",
    "保存しなければならないとき、システムは通知を送る。",
    "利用者が設定を開いたとき、システムは「保存しなければならない」と表示する。",
  ];
  for (const sentence of rejected) assert.notEqual(shallProblem(sentence, "ja"), "", sentence);
});

test("en obligations ignore quoted SHALL", () => {
  assert.equal(shallProblem("When a clerk reissues an invoice, the system SHALL issue a copy.", "en"), "");
  assert.equal(shallProblem('When a user opens terms, the system SHALL show "You SHALL agree" as plain text.', "en"), "");
  assert.equal(shallProblem("When a user opens help, the system SHALL show `SHALL` as plain text.", "en"), "");
  assert.notEqual(shallProblem("When a clerk reissues an invoice, the system should issue a copy.", "en"), "");
  assert.notEqual(shallProblem("When a clerk reissues an invoice, the system SHALL issue a copy and SHALL notify.", "en"), "");
  assert.notEqual(shallProblem('When a user opens terms, the system shows "You SHALL agree".', "en"), "");
});

function prepareInvoiceWithReprint(dir) {
  prepare(dir);
  writeInvoiceIssue(dir);
  const invoice = path.join(dir, "docs/issues/invoice-reissue/requirements.md");
  fs.appendFileSync(invoice, `
#### REQ-INV-NEW-2: Reprint invoice
- Process: Reprint invoice (EQ)
When a clerk reprints an invoice, the system SHALL issue a copy.

##### Scenario: Reprint
- **Given** an issued invoice
- **When** the clerk reprints it
- **Then** a copy is issued
`);
  const design = path.join(dir, "docs/issues/invoice-reissue/design.md");
  fs.writeFileSync(design, read(dir, "docs/issues/invoice-reissue/design.md").replace("| REQ-INV-NEW-1 | InvoiceService | Integration |", "| REQ-INV-NEW-1 | InvoiceService | Integration |\n| REQ-INV-NEW-2 | InvoiceService | Integration |"));
  appendInvoiceTestIds(dir, ["REQ-INV-NEW-2"]);
  const applied = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.equal(applied.status, 0, applied.stdout + applied.stderr);
  commitAll(dir, "docs: invoice");
}

function installedSkill(dir, name, file) {
  const config = JSON.parse(read(dir, "sdd.config.json"));
  return read(dir, `${config.skillsDir[0]}/skills/${name}/${file}`);
}

test("the req and design examples pass check and apply together", () => {
  const dir = tempRepo();
  prepareInvoiceWithReprint(dir);
  const issue = path.join(dir, "docs/issues/credit-note");
  fs.mkdirSync(issue, { recursive: true });
  fs.writeFileSync(path.join(issue, "proposal.md"), `# Credit notes

## Why
- Background: Returned orders keep their charge.
- Affected: Billing clerks
- Outcome: A returned order can be credited.

## What Changes
- Credit notes for returned orders.

## Impact
- Type: feat
- Capabilities:
  - New: /specs/returns/credit-note (new domain: returns)
  - Changed: /specs/billing/invoice
- Steering: /steering/product.md, /steering/glossary.md, /steering/tech.md, /steering/messaging.md (new)
- Decisions: Candidate - delivery to accounting
- Code: src/returns

## Out of Scope
- Partial refunds
`);
  const requirements = path.join(issue, "requirements.md");
  fs.writeFileSync(requirements, installedSkill(dir, "sdd-req", "example.md"));
  fs.writeFileSync(path.join(issue, "research.md"), installedSkill(dir, "sdd-design", "example-research.md"));
  fs.writeFileSync(path.join(issue, "design.md"), installedSkill(dir, "sdd-design", "example-design.md"));
  const stamped = sdd(dir, ["stamp", "--issue", "credit-note"]);
  assert.equal(stamped.status, 0, stamped.stdout + stamped.stderr);
  assert.equal((read(dir, "docs/issues/credit-note/requirements.md").match(/^- base: /gm) || []).length, 3);
  assert.equal((read(dir, "docs/issues/credit-note/design.md").match(/^- base: /gm) || []).length, 1);
  const checked = sdd(dir, ["check", "--issue", "credit-note"]);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.equal(checked.stdout, "ok: issue credit-note\n");
  const stampedText = read(dir, "docs/issues/credit-note/requirements.md");
  fs.writeFileSync(requirements, stampedText.replace("- Kind: Event", "- Kind: Webhook"));
  assert.match(sdd(dir, ["check", "--issue", "credit-note"]).stdout, /IF_FIELDS/);
  fs.writeFileSync(requirements, stampedText);
  const designPath = path.join(issue, "design.md");
  const stampedDesign = read(dir, "docs/issues/credit-note/design.md");
  fs.writeFileSync(designPath, stampedDesign.replace("##### Messaging", "### Messaging"));
  assert.match(sdd(dir, ["check", "--issue", "credit-note"]).stdout, /DELTA_HEADING/);
  fs.writeFileSync(designPath, stampedDesign.replace("#### Stack\n", ""));
  assert.match(sdd(dir, ["check", "--issue", "credit-note"]).stdout, /DELTA_HEADING Messaging sits under SECTIONS without an item heading/);
  fs.writeFileSync(designPath, stampedDesign);
  const researchPath = path.join(issue, "research.md");
  const researchText = read(dir, "docs/issues/credit-note/research.md");
  fs.writeFileSync(researchPath, researchText.replace("- slug: broker-events-for-accounting", "- slug: 会計イベント"));
  assert.match(sdd(dir, ["check", "--issue", "credit-note"]).stdout, /ADR_SLUG/);
  fs.writeFileSync(researchPath, researchText);
  commitAll(dir, "docs: credit note");
  const applied = sdd(dir, ["apply", "--issue", "credit-note"]);
  assert.equal(applied.status, 0, applied.stdout + applied.stderr);
  assert.match(read(dir, "docs/knowledge/specs/returns/credit-note/spec.md"), /### REQ-CRN-1: Issue credit note/);
  assert.doesNotMatch(read(dir, "docs/knowledge/specs/billing/invoice/spec.md"), /REQ-INV-2/);
  assert.match(read(dir, "docs/knowledge/decision/1-broker-events-for-accounting.md"), /## Pros and Cons of the Options/);
  assert.doesNotMatch(read(dir, "docs/knowledge/decision/1-broker-events-for-accounting.md"), /slug:/);
  assert.match(read(dir, "docs/knowledge/steering/tech.md"), /Rationale: \[ADR-1\]/);
  assert.match(read(dir, "docs/knowledge/steering/tech.md"), /^## Stack\n[\s\S]*^### Messaging$/m);
  assert.doesNotMatch(read(dir, "docs/knowledge/steering/tech.md"), /^#####/m);
  assert.match(read(dir, "docs/knowledge/steering/messaging.md"), /Rationale: \[ADR-1\]/);
  assert.match(read(dir, "docs/knowledge/steering/glossary.md"), /### Issued invoice/);
  assert.match(read(dir, "docs/knowledge/specs/returns/credit-note/data.md"), /DATA-CRN-1 is the record/);
  const after = sdd(dir, ["check"]);
  assert.equal(after.status, 0, after.stdout + after.stderr);
  const reapplied = sdd(dir, ["check", "--issue", "credit-note"]);
  assert.equal(reapplied.stdout, "ok: issue credit-note\n");
  commitAll(dir, "docs: apply credit note");
  assert.equal(sdd(dir, ["apply", "--issue", "credit-note"]).status, 0);
  assert.equal(git(["status", "--porcelain"], dir).stdout, "");
});

test("the sdd-steering example passes check", () => {
  const dir = tempRepo();
  prepareInvoiceWithReprint(dir);
  const example = installedSkill(dir, "sdd-steering", "example.md");
  const files = [...example.matchAll(/^## (\S+\.md)\n\n```markdown\n([\s\S]*?)\n```$/gm)];
  assert.deepEqual(files.map((match) => match[1]), ["product.md", "glossary.md", "architecture.md", "tech.md", "structure.md"]);
  for (const [, name, body] of files) fs.writeFileSync(path.join(dir, "docs/knowledge/steering", name), `${body}\n`);
  assert.equal(sdd(dir, ["index"]).status, 0);
  const checked = sdd(dir, ["check"]);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  assert.equal(checked.stdout, "ok: tree\n");
  assert.equal(sdd(dir, ["check", "--scope", "setup"]).stdout, "ok: setup\n");
  assert.equal(JSON.parse(sdd(dir, ["check", "--format", "json"]).stdout).ok, true);
});

test("sdd-req lists every fixed field value", () => {
  const skill = fs.readFileSync(new URL("../templates/skills/sdd-req/SKILL.md", import.meta.url), "utf8");
  for (const value of [...KINDS, ...DIRECTIONS, ...CLASSIFICATIONS, ...CHARACTERISTICS, ...VERIFICATIONS]) {
    assert.match(skill, new RegExp(`\`${value}\``), value);
  }
});

test("init through close check ships one package version", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    manual: ["[x] Confirm invoice on screen"],
  });
  commitAll(dir, "docs: proposal");
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const applied = sdd(dir, ["apply"]);
  assert.equal(applied.status, 0, applied.stdout);
  const closed = sdd(dir, ["check", "--stage", "close"]);
  assert.equal(closed.status, 0, closed.stdout);
  const version = sdd(dir, ["--version"]);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  assert.equal(version.status, 0, version.stderr);
  assert.equal(version.stdout.trim(), config.version);
  assert.equal(config.version, "1.5.0");
  assert.match(read(dir, "docs/knowledge/specs/billing/invoice/spec.md"), /REQ-INV-1/);
  assert.doesNotMatch(read(dir, "src/invoice.js"), /-NEW-/);
});

test("check --stage impl runs testCommand and reports human verification separately", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\n");
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    manual: ["[ ] Check on screen", "[ ] Confirm error text"],
  });
  commitAll(dir, "docs: verification");
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  config.testCommand = "node -e \"process.exit(0)\"";
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  commitAll(dir, "docs: proposal");
  const ok = sdd(dir, ["check", "--stage", "impl", "--format", "json"]);
  assert.equal(ok.status, 0, ok.stdout);
  const body = JSON.parse(ok.stdout);
  assert.equal(body.ok, true);
  assert.match(body.notes.map((item) => item.rule).join(","), /IMPL_HUMAN_PENDING/);
  config.testCommand = "node -e \"process.exit(3)\"";
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  const failed = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(failed.stdout, /IMPL_TEST_COMMAND/);
  fs.unlinkSync(path.join(dir, "test/invoice.test.js"));
  const missing = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(missing.stdout, /TRACEABILITY_TEST/);
});

test("check --stage impl reads untracked test files without git add", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  commitAll(dir, "docs: proposal");
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\n");
  const tracked = sdd(dir, ["check", "--stage", "impl", "--format", "json"]);
  assert.equal(tracked.status, 0, tracked.stdout);
  assert.equal(JSON.parse(tracked.stdout).ok, true);
  fs.mkdirSync(path.join(dir, "node_modules"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n");
  fs.writeFileSync(path.join(dir, "node_modules/ignored.test.js"), "// REQ-INV-NEW-1\n");
  fs.unlinkSync(path.join(dir, "test/invoice.test.js"));
  const ignored = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(ignored.stdout, /TRACEABILITY_TEST/);
});

test("status rejects invalid --issue names with USAGE", () => {
  const dir = tempRepo();
  prepare(dir);
  const traversal = sdd(dir, ["status", "--issue", ".."]);
  assert.equal(traversal.status, 2);
  assert.match(traversal.stdout, /USAGE/);
  const regexp = sdd(dir, ["status", "--issue", "fix(a"]);
  assert.equal(regexp.status, 2);
  assert.match(regexp.stdout, /USAGE/);
});

test("update succeeds when sdd.config.json omits skillsDir", () => {
  const dir = tempRepo();
  assert.equal(initRepo(dir).status, 0);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  delete config.skillsDir;
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  const updated = run([cliPath, "update"], dir);
  assert.equal(updated.status, 0, updated.stderr + updated.stdout);
  assert.deepEqual(JSON.parse(read(dir, "sdd.config.json")).skillsDir, [".agents"]);
  assert.equal(fs.existsSync(path.join(dir, ".agents/skills/sdd-init/SKILL.md")), true);
});

test("status --base treats the given ref as the base branch", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: proposal");
  git(["checkout", "-b", "develop"], dir);
  const asFeature = sdd(dir, ["status"]);
  assert.match(asFeature.stdout, /develop:/);
  const asBase = sdd(dir, ["status", "--base", "develop"]);
  assert.match(asBase.stdout, /invoice-reissue:/);
  assert.doesNotMatch(asBase.stdout, /^develop:/m);
});

test("check --base develop skips issue auto-detect on develop branch", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "develop"], dir);
  const plain = sdd(dir, ["check"]);
  assert.equal(plain.status, 2);
  assert.match(plain.stdout, /ISSUE_NOT_FOUND/);
  const knowledge = sdd(dir, ["check", "--scope", "knowledge", "--base", "develop"]);
  assert.equal(knowledge.status, 0, knowledge.stdout);
});

test("next --base treats the given ref as the base branch", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: proposal");
  git(["checkout", "-b", "develop"], dir);
  const onFeatureBranch = sdd(dir, ["next"]);
  assert.equal(onFeatureBranch.status, 0, onFeatureBranch.stderr + onFeatureBranch.stdout);
  assert.match(onFeatureBranch.stdout, /--issue develop/);
  assert.doesNotMatch(onFeatureBranch.stdout, /invoice-reissue/);
  const resolved = sdd(dir, ["next", "--base", "develop"]);
  assert.equal(resolved.status, 0, resolved.stderr + resolved.stdout);
  assert.match(resolved.stdout, /invoice-reissue/);
  assert.match(resolved.stdout, /check --stage verify --issue invoice-reissue --base develop/);
  const json = JSON.parse(sdd(dir, ["next", "--base", "develop", "--format", "json"]).stdout);
  assert.equal(json.issue, "invoice-reissue");
  assert.match(json.command, /--base develop/);
});

test("status lists phase and next skill", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  fs.rmSync(path.join(dir, "docs/issues/invoice-reissue/design.md"));
  commitAll(dir, "docs: proposal on main");
  git(["checkout", "-b", "invoice-reissue"], dir);
  const onBranch = sdd(dir, ["status"]);
  assert.match(onBranch.stdout, /invoice-reissue: verification -> \/sdd-verify/);
  assert.match(onBranch.stdout, /optional.*sdd-design|hard-to-reverse/i);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  const ready = sdd(dir, ["status"]);
  assert.match(ready.stdout, /\/sdd-impl/);
  const all = sdd(dir, ["status", "--all", "--format", "json"]);
  const parsed = JSON.parse(all.stdout);
  assert.ok(parsed.issues.some((item) => item.issue === "invoice-reissue"));
});

test("check --scope knowledge passes without an issue directory on the branch", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "docs-lessons-review-2026-11"], dir);
  const plain = sdd(dir, ["check"]);
  assert.equal(plain.status, 2);
  assert.match(plain.stdout, /ISSUE_NOT_FOUND/);
  const knowledge = sdd(dir, ["check", "--scope", "knowledge"]);
  assert.equal(knowledge.status, 0, knowledge.stdout);
  assert.match(knowledge.stdout, /ok: knowledge/);
});

test("check --allow-missing succeeds without an issue directory", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: proposal");
  assert.equal(sdd(dir, ["apply", "--issue", "invoice-reissue"]).status, 0);
  fs.rmSync(path.join(dir, "docs/issues/invoice-reissue"), { recursive: true, force: true });
  commitAll(dir, "docs: close issue dir");
  const strict = sdd(dir, ["check", "--stage", "close"]);
  assert.equal(strict.status, 2);
  assert.match(strict.stdout, /ISSUE_NOT_FOUND/);
  const relaxed = sdd(dir, ["check", "--stage", "close", "--allow-missing"]);
  assert.equal(relaxed.status, 0, relaxed.stdout);
  assert.match(relaxed.stdout, /ok: tree/);
  const unknown = sdd(dir, ["check", "--if-issue"]);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stdout, /Usage:/);
});

test("update removes obsolete sdd-brownfield skill", () => {
  const dir = tempRepo();
  assert.equal(initRepo(dir).status, 0);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  const brown = path.join(dir, `${config.skillsDir[0]}/skills/sdd-brownfield`);
  fs.mkdirSync(brown, { recursive: true });
  fs.writeFileSync(path.join(brown, "SKILL.md"), "# obsolete brownfield\n");
  const updated = run([cliPath, "update"], dir);
  assert.equal(updated.status, 0, updated.stderr);
  assert.match(updated.stderr, /UPDATE_REMOVED_SKILL Removed obsolete skill sdd-brownfield/);
  assert.equal(fs.existsSync(brown), false);
});

test("check reports stale steering indexes read-only and check --fix heals them", () => {
  const dir = tempRepo();
  prepare(dir);
  const rel = "docs/knowledge/steering/index.md";
  fs.writeFileSync(path.join(dir, rel), `${read(dir, rel).trim()}\n<!-- manual steering edit without index -->\n`);
  const stale = sdd(dir, ["check"]);
  assert.equal(stale.status, 1, stale.stdout);
  assert.match(stale.stdout, /INDEX_STALE/);
  assert.match(read(dir, rel), /manual steering edit without index/);
  const fixed = sdd(dir, ["check", "--fix"]);
  assert.equal(fixed.status, 0, fixed.stdout);
  assert.doesNotMatch(read(dir, rel), /manual steering edit without index/);
  assert.match(fixed.stdout, /ok: tree/);
});

test("impl check requires requirement ids in tests or locked files", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  fs.unlinkSync(path.join(dir, "test/invoice.test.js"));
  const checked = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.match(checked.stdout, /TRACEABILITY_TEST/);
});

test("check requires Process on ADDED and MODIFIED requirements", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  const requirements = path.join(dir, "docs/issues/invoice-reissue/requirements.md");
  let text = read(dir, "docs/issues/invoice-reissue/requirements.md");
  text = text.replace("- Process: Issue invoice (EO)\n", "");
  fs.writeFileSync(requirements, text);
  commitAll(dir, "docs: drop process");
  const failed = sdd(dir, ["check", "--issue", "invoice-reissue"]);
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /REQ_PROCESS/);
});

test("check rejects conflicting Process types for one name", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  const requirements = path.join(dir, "docs/issues/invoice-reissue/requirements.md");
  fs.appendFileSync(requirements, `
### ADDED
#### REQ-INV-NEW-2: Extra rule
- Process: Issue invoice (EI)
When x, the system SHALL x.

##### Scenario: S
- **Given** g
- **When** w
- **Then** t
`);
  commitAll(dir, "docs: conflict");
  const failed = sdd(dir, ["check", "--issue", "invoice-reissue"]);
  assert.equal(failed.status, 1);
  assert.match(failed.stdout, /REQ_PROCESS/);
  assert.match(failed.stdout, /cannot be both/);
});

test("check allows permanent specs without Process lines", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: proposal");
  assert.equal(sdd(dir, ["apply", "--issue", "invoice-reissue"]).status, 0);
  const specPath = path.join(dir, "docs/knowledge/specs/billing/invoice/spec.md");
  const withoutProcess = read(dir, "docs/knowledge/specs/billing/invoice/spec.md").replace(/^- Process:.*\n/m, "");
  fs.writeFileSync(specPath, withoutProcess);
  commitAll(dir, "docs: legacy spec without Process");
  assert.doesNotMatch(read(dir, "docs/knowledge/specs/billing/invoice/spec.md"), /^-\s+Process:/m);
  assert.equal(sdd(dir, ["check", "--scope", "knowledge"]).status, 0);
});

test("update stops before overwriting when migrate is required and removes obsolete skills", () => {
  const dir = tempRepo();
  assert.equal(initRepo(dir).status, 0);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  const skillRel = `${config.skillsDir[0]}/skills/sdd-req/SKILL.md`;
  const before = read(dir, skillRel);
  fs.mkdirSync(path.join(dir, `${config.skillsDir[0]}/skills/sdd-legacy`), { recursive: true });
  fs.writeFileSync(path.join(dir, `${config.skillsDir[0]}/skills/sdd-legacy/SKILL.md`), "# legacy\n");
  fs.mkdirSync(path.join(dir, `${config.skillsDir[0]}/skills/sdd-task`), { recursive: true });
  fs.writeFileSync(path.join(dir, `${config.skillsDir[0]}/skills/sdd-task/SKILL.md`), "# task\n");
  fs.mkdirSync(path.join(dir, `${config.skillsDir[0]}/skills/my-custom-skill`), { recursive: true });
  fs.writeFileSync(path.join(dir, `${config.skillsDir[0]}/skills/my-custom-skill/SKILL.md`), "# mine\n");
  config.formatVersion = 0;
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  const blocked = run([cliPath, "update"], dir);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stdout, /migrate is required/);
  assert.equal(read(dir, skillRel), before);
  config.formatVersion = 1;
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  const updated = run([cliPath, "update"], dir);
  assert.equal(updated.status, 0, updated.stderr);
  assert.match(updated.stderr, /UPDATE_REMOVED_SKILL/);
  assert.equal(fs.existsSync(path.join(dir, `${config.skillsDir[0]}/skills/sdd-legacy`)), false);
  assert.equal(fs.existsSync(path.join(dir, `${config.skillsDir[0]}/skills/sdd-task`)), false);
  assert.equal(fs.existsSync(path.join(dir, `${config.skillsDir[0]}/skills/my-custom-skill`)), true);
  assert.equal(read(dir, `${config.skillsDir[0]}/skills/my-custom-skill/SKILL.md`), "# mine\n");
});

test("status at proposal stage distinguishes normal and quick issues", () => {
  const dir = tempRepo();
  prepare(dir);
  const issueDir = path.join(dir, "docs/issues/proposal-only");
  fs.mkdirSync(issueDir, { recursive: true });
  const normalProposal = `# Typos in readme

## Why
- Background: Text is wrong.
- Affected: Readers
- Outcome: Text is fixed.

## What Changes
- Fix spelling.

## Impact
- Type: fix
- Capabilities: none
- Steering: /steering/tech.md - Stack
- Decisions: none
- Code: README.md

## Out of Scope
- Layout
`;
  const quickProposal = `# Fix log level

## Why
- Background: Too noisy.
- Affected: Developers
- Outcome: Quieter logs.

## What Changes
- Lower default level.

## Impact
- Type: fix
- Capabilities: none
- Steering: none
- Decisions: none
- Code: src/log.js

## Out of Scope
- Metrics
`;
  fs.writeFileSync(path.join(issueDir, "proposal.md"), normalProposal);
  commitAll(dir, "docs: normal proposal on main");
  git(["checkout", "-b", "proposal-only"], dir);
  const normalStatus = sdd(dir, ["status"]);
  assert.match(normalStatus.stdout, /proposal-only: proposal -> \/sdd-req/);

  git(["checkout", "main"], dir);
  const protoIssue = path.join(dir, "docs/issues/proto-first");
  fs.mkdirSync(protoIssue, { recursive: true });
  const protoProposal = `# Billing preview

## Why
- Background: Clerks guess refund flow.
- Affected: Clerks
- Outcome: Agreed UX before specs.

## What Changes
- Preview credit-note flow.

## Impact
- Type: feat
- Capabilities: New /specs/billing/credit-note
- Steering: none
- Decisions: none
- Code: billing UI
- Customer prototype: needed

## Out of Scope
- Production persistence
`;
  fs.writeFileSync(path.join(protoIssue, "proposal.md"), protoProposal);
  commitAll(dir, "docs: proto proposal on main");
  git(["checkout", "-b", "proto-first"], dir);
  assert.match(sdd(dir, ["status"]).stdout, /proto-first: prototype -> \/sdd-proto/);
  fs.writeFileSync(path.join(protoIssue, "intent.md"), installedSkill(dir, "sdd-proto", "example-intent.md"));
  assert.match(sdd(dir, ["next"]).stdout, /\/sdd-req: Customer intent approved; write requirements\.md/);
  assert.equal(proposalCustomerPrototype(protoProposal), "needed");
  assert.equal(intentApproved(fs.readFileSync(path.join(protoIssue, "intent.md"), "utf8")), true);
  fs.mkdirSync(path.join(protoIssue, "proto"), { recursive: true });
  fs.writeFileSync(path.join(protoIssue, "proto/index.html"), "<!-- prototype -->\n");
  assert.equal(sdd(dir, ["check", "--issue", "proto-first"]).status, 0);
  fs.writeFileSync(path.join(protoIssue, "intent.md"), "## Status\nnot approved\n");
  assert.match(sdd(dir, ["status"]).stdout, /proto-first: prototype -> \/sdd-proto/);
  fs.writeFileSync(path.join(protoIssue, "intent.md"), "## Status\npending — customer has not approved yet\n");
  assert.match(sdd(dir, ["next"]).stdout, /\/sdd-proto:/);

  git(["checkout", "main"], dir);
  const skipProtoIssue = path.join(dir, "docs/issues/skip-proto");
  fs.mkdirSync(skipProtoIssue, { recursive: true });
  fs.writeFileSync(path.join(skipProtoIssue, "proposal.md"), protoProposal.replace("- Customer prototype: needed", "- Customer prototype: `skip` (spec clear)"));
  commitAll(dir, "docs: skip-proto proposal");
  git(["checkout", "-b", "skip-proto"], dir);
  assert.match(sdd(dir, ["status"]).stdout, /skip-proto: proposal -> \/sdd-req/);
  assert.equal(proposalCustomerPrototype("- Customer prototype: `skip` (spec clear)"), "skip");

  git(["checkout", "main"], dir);
  const quickIssue = path.join(dir, "docs/issues/quick-fix");
  fs.mkdirSync(quickIssue, { recursive: true });
  fs.writeFileSync(path.join(quickIssue, "proposal.md"), quickProposal);
  commitAll(dir, "docs: quick proposal on main");
  git(["checkout", "-b", "quick-fix"], dir);
  const quickStatus = sdd(dir, ["status"]);
  assert.match(quickStatus.stdout, /quick-fix: proposal -> \/sdd-quick/);

  writeVerification(dir, "quick-fix", { commands: ["node -e \"process.exit(0)\""] });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "quick-fix"]).status, 0);
  const quickReady = sdd(dir, ["status"]);
  assert.match(quickReady.stdout, /quick-fix: quick -> \/sdd-pr/);
});

test("PROTO-TEMP markers gate by check stage and issue phase", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: invoice issue");
  git(["checkout", "-b", "invoice-reissue"], dir);
  fs.writeFileSync(path.join(dir, "src/proto-ui.js"), "// PROTO-TEMP: fake billing data\nexport const ready = true;\n");
  fs.writeFileSync(path.join(dir, "src/not-a-marker.js"), "// PROTO-TEMPORARY: unrelated token\nexport const ok = true;\n");

  const duringReq = sdd(dir, ["check", "--issue", "invoice-reissue"]);
  assert.equal(duringReq.status, 0, duringReq.stdout);
  assert.doesNotMatch(duringReq.stdout, /PROTO_TEMP_REMAINING/);

  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    files: ["test/invoice.test.js"],
  });
  const duringVerify = sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]);
  assert.equal(duringVerify.status, 0, duringVerify.stdout);
  assert.doesNotMatch(duringVerify.stdout, /PROTO_TEMP_REMAINING/);

  const implBlocked = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.notEqual(implBlocked.status, 0);
  assert.match(implBlocked.stdout, /src\/proto-ui\.js:1: PROTO_TEMP_REMAINING/);
  assert.doesNotMatch(implBlocked.stdout, /not-a-marker\.js/);

  fs.writeFileSync(path.join(dir, "src/proto-ui.js"), "export const ready = true;\n");
  const implClean = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.doesNotMatch(implClean.stdout, /PROTO_TEMP_REMAINING/);

  fs.writeFileSync(path.join(dir, "src/proto-ui.js"), "// PROTO-TEMP: still here\nexport const ready = true;\n");
  const prBlocked = sdd(dir, ["check", "--issue", "invoice-reissue"]);
  assert.match(prBlocked.stdout, /PROTO_TEMP_REMAINING/);

  fs.writeFileSync(path.join(dir, "src/proto-ui.js"), "export const ready = true;\n");
  fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/proto-doc.md"), "# PROTO-TEMP: docs example\n");
  const config = JSON.parse(read(dir, "sdd.config.json"));
  const skillProto = path.join(dir, config.skillsDir[0], "skills/sdd-proto/local-example.md");
  fs.writeFileSync(skillProto, "PROTO-TEMP: skills tree example\n");
  const noFalsePositives = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.doesNotMatch(noFalsePositives.stdout, /PROTO_TEMP_REMAINING/);

  const crlfPath = path.join(dir, "src/crlf-proto.js");
  fs.writeFileSync(crlfPath, "// line one\r\n// PROTO-TEMP: crlf line\r\nexport {}\r\n");
  const crlfBlocked = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.match(crlfBlocked.stdout, /src\/crlf-proto\.js:2: PROTO_TEMP_REMAINING/);

  fs.writeFileSync(crlfPath, "export {}\n");
  fs.writeFileSync(path.join(dir, "src/proto-ui.js"), "// PROTO-TEMP: close gate\nexport const ready = true;\n");
  const closeBlocked = sdd(dir, ["check", "--stage", "close", "--issue", "invoice-reissue"]);
  assert.match(closeBlocked.stdout, /PROTO_TEMP_REMAINING/);

  git(["checkout", "main"], dir);
  const protoIssueDir = path.join(dir, "docs/issues/proto-marker");
  fs.mkdirSync(protoIssueDir, { recursive: true });
  fs.writeFileSync(path.join(protoIssueDir, "proposal.md"), `# Proto marker issue

## Why
- Background: Need UX sign-off.
- Affected: Users
- Outcome: Agreed UI.

## What Changes
- Preview screen.

## Impact
- Type: feat
- Capabilities: New /specs/ui/preview
- Steering: none
- Decisions: none
- Code: src/preview.js
- Customer prototype: needed

## Out of Scope
- Persistence
`);
  commitAll(dir, "docs: proto-marker proposal");
  git(["checkout", "-b", "proto-marker"], dir);
  fs.writeFileSync(path.join(dir, "src/preview.js"), "// PROTO-TEMP: in-app proto\nexport const preview = true;\n");
  const prototypePhase = sdd(dir, ["check", "--issue", "proto-marker"]);
  assert.equal(prototypePhase.status, 0, prototypePhase.stdout);
  assert.doesNotMatch(prototypePhase.stdout, /PROTO_TEMP_REMAINING/);
});

test("PROTO-TEMP scan respects gitignore and detached HEAD check without --issue", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: invoice issue");
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    files: ["test/invoice.test.js"],
  });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  fs.writeFileSync(path.join(dir, "src/proto-ui.js"), "export const ready = true;\n");
  fs.writeFileSync(path.join(dir, ".gitignore"), "dist/\n");
  fs.mkdirSync(path.join(dir, "dist"), { recursive: true });
  fs.writeFileSync(path.join(dir, "dist/bundle.js"), "// PROTO-TEMP: ignored build artifact\n");
  const gitignoredDist = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.equal(gitignoredDist.status, 0, gitignoredDist.stdout);
  assert.doesNotMatch(gitignoredDist.stdout, /PROTO_TEMP_REMAINING/);
  assert.doesNotMatch(gitignoredDist.stdout, /dist\/bundle\.js/);

  fs.writeFileSync(path.join(dir, "src/proto-ui.js"), "// PROTO-TEMP: post-verify PR\nexport const ready = true;\n");
  commitAll(dir, "feat: proto temp for detach check");
  const detachAt = git(["rev-parse", "HEAD"], dir).stdout.trim();
  assert.equal(git(["checkout", "--detach", detachAt], dir).status, 0);
  const prCiFail = sdd(dir, ["check"]);
  assert.notEqual(prCiFail.status, 0);
  assert.match(prCiFail.stdout, /PROTO_TEMP_REMAINING/);

  const protoDir = tempRepo();
  prepare(protoDir);
  const protoOnly = path.join(protoDir, "docs/issues/proto-detach");
  fs.mkdirSync(protoOnly, { recursive: true });
  fs.writeFileSync(path.join(protoOnly, "proposal.md"), `# Proto detach

## Why
- Background: UX unclear
- Affected: Users
- Outcome: Agreed preview

## What Changes
- Preview

## Impact
- Type: feat
- Capabilities: New /specs/ui/preview
- Steering: none
- Decisions: none
- Code: src/preview.js
- Customer prototype: needed

## Out of Scope
- Persistence
`);
  commitAll(protoDir, "docs: proto-detach proposal");
  git(["checkout", "-b", "proto-detach"], protoDir);
  fs.mkdirSync(path.join(protoDir, "src"), { recursive: true });
  fs.writeFileSync(path.join(protoDir, "src/preview.js"), "// PROTO-TEMP: prototype only\nexport const preview = true;\n");
  commitAll(protoDir, "proto: in-app preview");
  const protoDetachAt = git(["rev-parse", "HEAD"], protoDir).stdout.trim();
  assert.equal(git(["checkout", "--detach", protoDetachAt], protoDir).status, 0);
  const prCiAllow = sdd(protoDir, ["check"]);
  assert.equal(prCiAllow.status, 0, prCiAllow.stdout);
  assert.doesNotMatch(prCiAllow.stdout, /PROTO_TEMP_REMAINING/);
});

test("headingNodes ignores hash headings inside fenced code in requirements delta", () => {
  const markdown = `# Requirements

## Context
- Actors: Dev

## Open Questions

# Delta

## /specs/billing/invoice/spec.md

\`\`\`js
# comment not a heading
const x = 1;
\`\`\`

### ADDED

#### REQ-BILL-NEW-1 Amount
- The amount is shown.
`;
  const nodes = headingNodes(markdown);
  assert.ok(!nodes.some((node) => node.title === "comment not a heading"));
  assert.ok(nodes.some((node) => node.title === "REQ-BILL-NEW-1 Amount"));
  const delta = parseDeltaMarkdown(markdown, "requirements");
  assert.equal(delta.files.length, 1);
  assert.equal(delta.files[0].added.length, 1);
});

test("isQuickIssue is false when Capabilities are not all none", () => {
  const proposal = `# X

## Impact
- Capabilities:
  - New: /specs/foo
- Steering: none
- Decisions: none
`;
  assert.equal(isQuickIssue({ requirements: "", design: "", proposal }), false);
});

test("check --stage impl accepts verification command with large stdout", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  const bigOut = "node -e \"process.stdout.write('x'.repeat(2 * 1024 * 1024)); process.exit(0)\"";
  writeVerification(dir, "invoice-reissue", { commands: [bigOut] });
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\n");
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  const impl = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.equal(impl.status, 0, impl.stdout);
});

test("sync-base without sdd.config.json reports SETUP_CONFIG_MISSING", () => {
  const dir = tempRepo();
  assert.equal(initRepo(dir).status, 0);
  const scriptPath = path.join(dir, ".agents/skills/sdd-scripts/sdd.mjs");
  fs.rmSync(path.join(dir, "sdd.config.json"));
  const sync = run([scriptPath, "sync-base"], dir);
  assert.equal(sync.status, 2);
  assert.match(sync.stderr, /SETUP_CONFIG_MISSING/);
});

test("design-free issue passes verify, impl, apply, close without design.md", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.rmSync(path.join(dir, "docs/issues/invoice-reissue/design.md"));
  commitAll(dir, "docs: requirements without design");
  const afterReq = sdd(dir, ["status"]);
  assert.match(afterReq.stdout, /verification -> \/sdd-verify/);
  assert.match(afterReq.stdout, /hard-to-reverse|optional/i);
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    manual: ["[x] Confirm invoice on screen"],
  });
  commitAll(dir, "docs: verification");
  assert.equal(sdd(dir, ["check", "--issue", "invoice-reissue"]).status, 0);
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  assert.equal(sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]).status, 0);
  assert.equal(sdd(dir, ["apply", "--issue", "invoice-reissue"]).status, 0);
  assert.doesNotMatch(read(dir, "src/invoice.js"), /-NEW-/);
  const closed = sdd(dir, ["check", "--stage", "close", "--issue", "invoice-reissue"]);
  assert.equal(closed.status, 0, closed.stdout);
});

test("design.md present still enforces traceability on impl check", () => {
  const dir = tempRepo();
  prepare(dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    files: ["test/invoice.test.js"],
  });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  fs.unlinkSync(path.join(dir, "test/invoice.test.js"));
  const missing = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.match(missing.stdout, /TRACEABILITY_TEST/);
});

test("check --stage verify writes verification-lock.json from verification.md", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\nassert.fail('expected failing before impl');\n");
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""], files: ["test/invoice.test.js"] });
  commitAll(dir, "docs: verification plan");
  const locked = sdd(dir, ["check", "--stage", "verify", "--format", "json"]);
  assert.equal(locked.status, 0, locked.stdout);
  const body = JSON.parse(locked.stdout);
  assert.match(body.notes.map((item) => item.rule).join(","), /VERIF_LOCKED/);
  assert.ok(fs.existsSync(path.join(dir, "docs/issues/invoice-reissue/verification-lock.json")));
  const lock = JSON.parse(read(dir, "docs/issues/invoice-reissue/verification-lock.json"));
  assert.equal(lock.formatVersion, 1);
  assert.ok(lock.files["test/invoice.test.js"]);
});

test("check --stage verify fails when a locked file is missing", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { files: ["test/missing.test.js"] });
  const missing = sdd(dir, ["check", "--stage", "verify"]);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /VERIF_FILE_MISSING/);
});

test("check --stage impl detects tampered locked files and changed verification.md", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\noriginal\n");
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""], files: ["test/invoice.test.js"] });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\nweakened\n");
  const tampered = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(tampered.stdout, /VERIF_LOCK_TAMPERED/);
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\noriginal\n");
  const mdPath = path.join(dir, "docs/issues/invoice-reissue/verification.md");
  fs.writeFileSync(mdPath, read(dir, "docs/issues/invoice-reissue/verification.md").replace(
    "node -e \"process.exit(0)\"",
    "node -e \"process.exit(9)\"",
  ));
  const definition = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(definition.stdout, /VERIF_LOCK_DEFINITION/);
});

test("check --stage impl requires lock before implementation and runs locked commands", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  const noLock = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(noLock.stdout, /VERIF_LOCK_MISSING/);
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  config.testCommand = "node -e \"process.exit(0)\"";
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\n");
  const ok = sdd(dir, ["check", "--stage", "impl", "--format", "json"]);
  assert.equal(ok.status, 0, ok.stdout);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(2)\""] });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const cmdFail = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(cmdFail.stdout, /VERIF_COMMAND_FAIL/);
});

test("verification parser rejects empty mechanical verification", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.writeFileSync(path.join(dir, "docs/issues/invoice-reissue/verification.md"), "# Mechanical verification\n\n## Commands\n\n## Locked files\n\n");
  const empty = sdd(dir, ["check", "--stage", "verify"]);
  assert.match(empty.stdout, /VERIF_EMPTY/);
  assert.equal((empty.stdout.match(/VERIF_EMPTY/g) || []).length, 1);
});

test("apply refuses tampered locked files before rewriting provisional ids", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.rmSync(path.join(dir, "docs/issues/invoice-reissue/design.md"));
  commitAll(dir, "docs: requirements without design");
  const srcBefore = read(dir, "src/invoice.js");
  const requirementsBefore = read(dir, "docs/issues/invoice-reissue/requirements.md");
  const specPath = path.join(dir, "docs/knowledge/specs/billing/invoice/spec.md");
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    files: ["test/invoice.test.js"],
  });
  commitAll(dir, "docs: verification");
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const testBefore = "// REQ-INV-NEW-1\noriginal assertion\n";
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), testBefore);
  const lockBefore = read(dir, "docs/issues/invoice-reissue/verification-lock.json");
  const tampered = sdd(dir, ["apply", "--issue", "invoice-reissue"]);
  assert.notEqual(tampered.status, 0);
  assert.match(tampered.stdout, /VERIF_LOCK_TAMPERED/);
  assert.equal(read(dir, "test/invoice.test.js"), testBefore);
  assert.equal(read(dir, "src/invoice.js"), srcBefore);
  assert.equal(read(dir, "docs/issues/invoice-reissue/requirements.md"), requirementsBefore);
  assert.equal(fs.existsSync(specPath), false);
  assert.match(read(dir, "test/invoice.test.js"), /REQ-INV-NEW-1/);
  assert.equal(read(dir, "docs/issues/invoice-reissue/verification-lock.json"), lockBefore);
});

test("apply refreshes locked file hashes so close passes after provisional id rewrites", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.rmSync(path.join(dir, "docs/issues/invoice-reissue/design.md"));
  commitAll(dir, "docs: requirements without design");
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    files: ["test/invoice.test.js"],
    manual: ["[x] Confirm invoice on screen"],
  });
  commitAll(dir, "docs: verification");
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  assert.equal(sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]).status, 0);
  assert.equal(sdd(dir, ["apply", "--issue", "invoice-reissue"]).status, 0);
  assert.match(read(dir, "test/invoice.test.js"), /REQ-INV-1/);
  assert.doesNotMatch(read(dir, "test/invoice.test.js"), /REQ-INV-NEW-1/);
  const closed = sdd(dir, ["check", "--stage", "close", "--issue", "invoice-reissue"]);
  assert.equal(closed.status, 0, closed.stdout);
});

test("design-free issue fails impl when a new requirement has no test coverage", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.rmSync(path.join(dir, "docs/issues/invoice-reissue/design.md"));
  fs.unlinkSync(path.join(dir, "test/invoice.test.js"));
  commitAll(dir, "docs: requirements without design or tests");
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const missing = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(missing.stdout, /TRACEABILITY_TEST/);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\n");
  const covered = sdd(dir, ["check", "--stage", "impl", "--format", "json"]);
  assert.equal(covered.status, 0, covered.stdout);
  assert.match(JSON.stringify(covered.stdout), /TRACEABILITY_COMMENT_ONLY/);
});

test("VERIF_COMMAND_FAIL hints when a dependency or binary is missing", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["sdd-orc-missing-binary-xyzzy --version"] });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const fail = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(fail.stdout, /VERIF_COMMAND_FAIL/);
  assert.match(fail.stdout, /dependency|missing|install/i);
});

test("verification commands with CI bypass guards emit VERIF_COMMAND_CI_GUARD", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["npm test || exit 0"] });
  const guarded = sdd(dir, ["check", "--stage", "verify"]);
  assert.match(guarded.stdout, /VERIF_COMMAND_CI_GUARD/);
});

test("checking manual verification items does not change the verification definition digest", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    manual: ["[ ] Confirm on screen"],
  });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const mdPath = path.join(dir, "docs/issues/invoice-reissue/verification.md");
  fs.writeFileSync(mdPath, read(dir, "docs/issues/invoice-reissue/verification.md").replace("[ ] Confirm on screen", "[x] Confirm on screen"));
  const checked = sdd(dir, ["check", "--stage", "impl"]);
  assert.equal(checked.status, 0, checked.stdout);
  assert.doesNotMatch(checked.stdout, /VERIF_LOCK_DEFINITION/);
});

test("deleting a manual verification item after lock triggers VERIF_LOCK_DEFINITION", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    manual: ["[ ] Confirm on screen", "[ ] Check error text"],
  });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const mdPath = path.join(dir, "docs/issues/invoice-reissue/verification.md");
  fs.writeFileSync(mdPath, read(dir, "docs/issues/invoice-reissue/verification.md").replace("- [ ] Check error text\n", ""));
  const changed = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(changed.stdout, /VERIF_LOCK_DEFINITION/);
});

test("check --stage impl skips testCommand when verification lock is missing", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  const config = JSON.parse(read(dir, "sdd.config.json"));
  config.testCommand = "node -e \"process.exit(9)\"";
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  const impl = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(impl.stdout, /VERIF_LOCK_MISSING/);
  assert.doesNotMatch(impl.stdout, /IMPL_TEST_COMMAND/);
});

test("check --stage impl does not run duplicate testCommand already in verification.md", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  const command = "node -e \"process.exit(9)\"";
  writeVerification(dir, "invoice-reissue", { commands: [command] });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  config.testCommand = command;
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\n");
  const impl = sdd(dir, ["check", "--stage", "impl", "--format", "json"]);
  assert.equal(impl.status, 1, impl.stdout);
  const body = JSON.parse(impl.stdout);
  assert.ok(body.diagnostics.some((item) => item.rule === "VERIF_COMMAND_FAIL"));
  assert.ok(!body.diagnostics.some((item) => item.rule === "IMPL_TEST_COMMAND"));
});

test("verify stage with CI guard does not write verification-lock.json", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["npm test || :"] });
  const guarded = sdd(dir, ["check", "--stage", "verify"]);
  assert.match(guarded.stdout, /VERIF_COMMAND_CI_GUARD/);
  assert.equal(fs.existsSync(path.join(dir, "docs/issues/invoice-reissue/verification-lock.json")), false);
});

test("invalid --issue exits 2 without throwing on regexp metacharacters", () => {
  const dir = tempRepo();
  prepare(dir);
  const bad = sdd(dir, ["check", "--issue", "fix(a"]);
  assert.equal(bad.status, 2);
  assert.match(bad.stdout, /USAGE/);
});

test("TRACEABILITY_TEST ignores requirement ids only in verification.md prose", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.unlinkSync(path.join(dir, "test/invoice.test.js"));
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    manual: ["[x] REQ-INV-NEW-1 noted here"],
  });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const impl = sdd(dir, ["check", "--stage", "impl"]);
  assert.match(impl.stdout, /TRACEABILITY_TEST/);
});

test("check --stage relock refreshes hashes after locked file changes and impl passes", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\nbefore merge\n");
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""], files: ["test/invoice.test.js"] });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  const lockBefore = JSON.parse(read(dir, "docs/issues/invoice-reissue/verification-lock.json"));
  assert.equal(lockBefore.relocks, undefined);
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\nafter merge\n");
  const tampered = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.match(tampered.stdout, /VERIF_LOCK_TAMPERED/);
  const relocked = sdd(dir, ["check", "--stage", "relock", "--issue", "invoice-reissue", "--reason", "Merged main and resolved test conflict", "--format", "json"]);
  assert.equal(relocked.status, 0, relocked.stdout);
  const notes = JSON.parse(relocked.stdout).notes.map((item) => item.rule);
  assert.ok(notes.includes("VERIF_RELOCKED"));
  assert.ok(notes.includes("VERIF_RELOCK_FILES"));
  const lockAfter = JSON.parse(read(dir, "docs/issues/invoice-reissue/verification-lock.json"));
  assert.equal(lockAfter.relocks.length, 1);
  assert.equal(lockAfter.relocks[0].reason, "Merged main and resolved test conflict");
  assert.deepEqual(lockAfter.relocks[0].changedFiles, ["test/invoice.test.js"]);
  assert.equal(lockAfter.relocks[0].definitionChanged, false);
  assert.notEqual(lockAfter.files["test/invoice.test.js"], lockBefore.files["test/invoice.test.js"]);
  const impl = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue"]);
  assert.equal(impl.status, 0, impl.stdout);
});

test("check --stage relock appends relocks history on each run", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\nv1\n");
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""], files: ["test/invoice.test.js"] });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  assert.equal(sdd(dir, ["check", "--stage", "relock", "--reason", "first"]).status, 0);
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\nv2\n");
  assert.equal(sdd(dir, ["check", "--stage", "relock", "--reason", "second"]).status, 0);
  const lock = JSON.parse(read(dir, "docs/issues/invoice-reissue/verification-lock.json"));
  assert.equal(lock.relocks.length, 2);
  assert.equal(lock.relocks[0].reason, "first");
  assert.equal(lock.relocks[1].reason, "second");
});

test("check --stage relock rejects missing or blank --reason", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\n");
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""], files: ["test/invoice.test.js"] });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const missing = sdd(dir, ["check", "--stage", "relock", "--issue", "invoice-reissue"]);
  assert.match(missing.stdout, /VERIF_RELOCK_REASON/);
  const blank = sdd(dir, ["check", "--stage", "relock", "--issue", "invoice-reissue", "--reason", "   "]);
  assert.match(blank.stdout, /VERIF_RELOCK_REASON/);
});

test("check --stage relock requires an existing verification-lock.json", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  const noLock = sdd(dir, ["check", "--stage", "relock", "--reason", "missing lock"]);
  assert.match(noLock.stdout, /VERIF_LOCK_MISSING/);
});

test("check --stage relock fails when a locked file is missing", () => {
  const dir = tempRepo();
  prepare(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\n");
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""], files: ["test/invoice.test.js"] });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  fs.unlinkSync(path.join(dir, "test/invoice.test.js"));
  const missing = sdd(dir, ["check", "--stage", "relock", "--reason", "should not write"]);
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /VERIF_FILE_MISSING/);
});
