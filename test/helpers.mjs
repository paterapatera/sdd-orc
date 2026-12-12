import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const cliPath = path.join(repoRoot, "src/cli.mjs");

const gitEnv = {
  ...process.env,
  GIT_AUTHOR_NAME: "test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "test",
  GIT_COMMITTER_EMAIL: "test@example.com",
};

export function run(args, cwd) {
  const result = spawnSync(process.execPath, args, { cwd, encoding: "utf8", env: gitEnv });
  return { status: result.status ?? 1, stdout: result.stdout || "", stderr: result.stderr || "" };
}

export function git(args, cwd) {
  return spawnSync("git", args, { cwd, encoding: "utf8", env: gitEnv });
}

export function tempRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sdd-orc-"));
  const created = git(["init", "-b", "main"], dir);
  if (created.status !== 0) throw new Error(created.stderr);
  return dir;
}

export function initRepo(dir, args = []) {
  return run([cliPath, "init", ...args], dir);
}

export function sdd(dir, args) {
  const config = JSON.parse(fs.readFileSync(path.join(dir, "sdd.config.json"), "utf8"));
  return run([path.join(dir, config.skillsDir[0], "skills/sdd-scripts/sdd.mjs"), ...args], dir);
}

const STEERING = {
  "product.md": ["Purpose", "Stakeholders and Users", "Capabilities Overview", "External Systems", "Operational Scenarios", "Constraints", "Related"],
  "glossary.md": ["Terms", "Related"],
  "architecture.md": ["Overview", "Quality Priorities", "Context View", "Component View", "Runtime View", "Deployment View", "Cross-cutting Concerns", "Related"],
  "tech.md": ["Stack", "Development Environment", "Common Commands", "Coding Conventions", "Testing Approach", "Related"],
  "structure.md": ["Repository Layout", "Module Boundaries", "Naming Conventions", "Dependency Rules", "Code-to-Specs Mapping", "Related"],
};

export function writeSteering(dir, docsDir = "docs") {
  const base = path.join(dir, docsDir, "knowledge", "steering");
  fs.mkdirSync(base, { recursive: true });
  for (const [filename, headings] of Object.entries(STEERING)) {
    const title = filename.replace(".md", "");
    const body = headings.map((heading) => `## ${heading}\n\n${heading} for the product.\n`).join("\n");
    fs.writeFileSync(path.join(base, filename), `---\ntype: Steering\ntitle: ${title}\ndescription: ${title} steering\ntags: [product]\n---\n# ${title}\n\n${body}`);
  }
}

export function commitAll(dir, message) {
  git(["add", "."], dir);
  return git(["commit", "-m", message], dir);
}

export function bareRemote(branch = "main") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sdd-bare-"));
  const created = git(["init", "--bare", "-b", branch], dir);
  if (created.status !== 0) throw new Error(created.stderr);
  return dir;
}

export function addOrigin(localDir, barePath) {
  const remotes = git(["remote"], localDir).stdout.split("\n").map((line) => line.trim()).filter(Boolean);
  if (!remotes.includes("origin")) git(["remote", "add", "origin", barePath], localDir);
  else git(["remote", "set-url", "origin", barePath], localDir);
}

export function pushOrigin(localDir, branch = "main") {
  const result = git(["push", "-u", "origin", branch], localDir);
  if (result.status !== 0) throw new Error(result.stderr || result.stdout || "git push failed");
  return result;
}

export function cloneRepo(barePath, extraArgs = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sdd-clone-"));
  const result = git(["clone", ...extraArgs, barePath, dir], process.cwd());
  if (result.status !== 0) throw new Error(result.stderr || result.stdout);
  return dir;
}

export function prepareRepo(dir) {
  const init = initRepo(dir);
  if (init.status !== 0) throw new Error(init.stderr || init.stdout);
  writeSteering(dir);
  const indexed = sdd(dir, ["index"]);
  if (indexed.status !== 0) throw new Error(indexed.stderr || indexed.stdout);
  commitAll(dir, "chore: skeleton");
}

export function attachReqProcess(content, name, type = "EQ") {
  if (/^-\s+Process:/m.test(content)) return content;
  const prefix = name === "none" ? "- Process: none\n" : `- Process: ${name} (${type})\n`;
  return `${prefix}${content}`;
}

export function writeInvoiceIssue(dir, docsDir = "docs") {
  const issue = path.join(dir, docsDir, "issues/invoice-reissue");
  fs.mkdirSync(issue, { recursive: true });
  fs.writeFileSync(path.join(issue, "proposal.md"), `# Issue an invoice

## Why
- Background: Orders have no invoice.
- Affected: Customers
- Outcome: An invoice exists after confirmation.

## What Changes
- The system issues an invoice when an order is confirmed.

## Impact
- Type: feat
- Capabilities:
  - New: /specs/billing/invoice (new domain: billing)
- Steering: none
- Decisions: none
- Code: src/invoice

## Out of Scope
- Payments
`);
  fs.writeFileSync(path.join(issue, "requirements.md"), `# Requirements

## Context
- Actors: Customer
- Current behavior: none
- Assumptions:
  - Orders can be confirmed.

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
- description: Issues invoices for confirmed orders.
- tags: [billing]

## /specs/billing/invoice/spec.md

### SECTIONS
#### Purpose
The invoice capability records invoices.

#### Scope
- In: confirmed orders
- Out: payments

### ADDED
#### REQ-INV-NEW-1: Issue invoice on confirmation
- Process: Issue invoice (EO)
When an order is confirmed, the system SHALL issue an invoice.

##### Scenario: Issue on confirmation
- **Given** a confirmed order
- **When** the confirmation is recorded
- **Then** an invoice is issued
`);
  fs.writeFileSync(path.join(issue, "design.md"), `# Design

## Overview
Issue an invoice when an order is confirmed.

## Requirements Traceability
| ID | Components | Test Level |
|---|---|---|
| REQ-INV-NEW-1 | InvoiceService | Integration |

## Components and Interfaces
### InvoiceService
- Location: src/invoice/ (new)
- Responsibility: Issue invoices.
- Depends on: none
- Provides: issue(orderId)

## Data Model
none

## Error Handling
none

## Testing Strategy
| Test Level | Runs on | Notes |
|---|---|---|
| Integration | Local | Invoice service |

## Migration
none
`);
  fs.mkdirSync(path.join(dir, "src"), { recursive: true });
  fs.writeFileSync(path.join(dir, "src/invoice.js"), "// covers REQ-INV-NEW-1\nexport const ready = true;\n");
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "// REQ-INV-NEW-1\n");
}

export function appendInvoiceTestIds(dir, ids) {
  const testPath = path.join(dir, "test/invoice.test.js");
  let content = fs.existsSync(testPath) ? fs.readFileSync(testPath, "utf8") : "";
  for (const id of ids) {
    if (!content.includes(id)) content += `// ${id}\n`;
  }
  fs.writeFileSync(testPath, content);
}

export function lockIssueVerification(dir, issue, options = {}) {
  writeVerification(dir, issue, options);
  const indexed = sdd(dir, ["index"]);
  if (indexed.status !== 0) throw new Error(indexed.stdout || indexed.stderr || "index failed");
  const locked = sdd(dir, ["check", "--stage", "verify", "--issue", issue]);
  if (locked.status !== 0) throw new Error(locked.stdout || locked.stderr || "verify lock failed");
}

export function writeVerification(dir, issue, { commands = [], files = [], manual = [] } = {}) {
  const issueDir = path.join(dir, "docs/issues", issue);
  const lines = [
    "# Mechanical verification",
    "",
    "## Commands",
    ...commands.map((command) => `- ${command}`),
    "",
    "## Locked files",
    ...files.map((file) => `- ${file}`),
    "",
  ];
  if (manual.length) {
    lines.push("## Manual verification", "", ...manual.map((item) => `- ${item}`), "");
  }
  fs.writeFileSync(path.join(issueDir, "verification.md"), lines.join("\n"));
}
