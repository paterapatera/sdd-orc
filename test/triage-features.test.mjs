import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  addOrigin,
  appendInvoiceTestIds,
  bareRemote,
  cloneRepo,
  commitAll,
  git,
  prepareRepo,
  pushOrigin,
  sdd,
  tempRepo,
  writeInvoiceIssue,
  writeVerification,
} from "./helpers.mjs";

function read(dir, rel) {
  return fs.readFileSync(path.join(dir, rel), "utf8");
}
import { parseUnifiedDiffAdded, resolveBaseRev } from "../src/script/git-diff.mjs";
import { validateAddedLinesStaticRules, validateStaticRulesConfig } from "../src/script/static-rules.mjs";
import { idOnDefinitionLines, idOnlyInComments } from "../src/script/traceability.mjs";

test("parseUnifiedDiffAdded lists added line numbers", () => {
  const diff = `diff --git a/a.js b/a.js
--- a/a.js
+++ b/a.js
@@ -1,0 +1,2 @@
+line one
+describe.skip('x')
`;
  const added = parseUnifiedDiffAdded(diff);
  assert.equal(added.length, 2);
  assert.equal(added[1].line, 2);
  assert.match(added[1].text, /skip/);
});

test("traceability detects comment-only versus definition-line ids", () => {
  const text = `// REQ-INV-NEW-1
it('covers REQ-INV-NEW-1', () => { expect(1).toBe(1); });
`;
  assert.equal(idOnlyInComments("// REQ-INV-NEW-1\n", "REQ-INV-NEW-1"), true);
  assert.ok(idOnDefinitionLines(text, "REQ-INV-NEW-1").length);
});

test("staticRules flags forbidden patterns on added lines only", () => {
  const dir = tempRepo();
  prepareRepo(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  config.staticRules = { forbidden: [".only("] };
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  fs.mkdirSync(path.join(dir, "test"), { recursive: true });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "it('REQ-INV-NEW-1', () => { expect(1).toBe(1); });\n");
  commitAll(dir, "test: base");
  fs.appendFileSync(path.join(dir, "test/invoice.test.js"), "it.only('bad', () => {});\n");
  commitAll(dir, "test: add only");
  const impl = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue", "--base", "main"]);
  assert.match(impl.stdout, /STATIC_FORBIDDEN/);
});

test("next command prints phase skill and checker command", () => {
  const dir = tempRepo();
  prepareRepo(dir);
  writeInvoiceIssue(dir);
  commitAll(dir, "docs: on main");
  git(["checkout", "-b", "invoice-reissue"], dir);
  const next = sdd(dir, ["next"]);
  assert.match(next.stdout, /verification.*\/sdd-verify/);
  assert.match(next.stdout, /check --stage verify/);
});

test("record-red stores redEvidence in verification-lock.json", () => {
  const dir = tempRepo();
  prepareRepo(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  appendInvoiceTestIds(dir, ["REQ-INV-NEW-1"]);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(2)\""] });
  const verify = sdd(dir, ["check", "--stage", "verify", "--record-red", "--issue", "invoice-reissue"]);
  assert.match(verify.stdout, /VERIF_RED_RECORDED/);
  const lock = JSON.parse(read(dir, "docs/issues/invoice-reissue/verification-lock.json"));
  assert.equal(lock.redEvidence[0].exitCode, 2);
});

test("VERIF_LOCK_REWRITTEN warns when lock is committed twice", () => {
  const dir = tempRepo();
  prepareRepo(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  commitAll(dir, "docs: lock v1");
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  commitAll(dir, "docs: lock v2");
  const impl = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue", "--base", "main"]);
  assert.match(impl.stdout, /VERIF_LOCK_REWRITTEN/);
});

test("scenario id traceability warns when tests omit REQ id hash suffix", () => {
  const dir = tempRepo();
  prepareRepo(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  const req = read(dir, "docs/issues/invoice-reissue/requirements.md");
  fs.writeFileSync(
    path.join(dir, "docs/issues/invoice-reissue/requirements.md"),
    `${req.trim()}\n\n##### Scenario: Issue on confirmation REQ-INV-NEW-1#S1\n- **Given** a confirmed order\n- **When** recorded\n- **Then** invoice issued\n`,
  );
  writeVerification(dir, "invoice-reissue", {
    commands: ["node -e \"process.exit(0)\""],
    files: ["test/invoice.test.js"],
  });
  fs.writeFileSync(path.join(dir, "test/invoice.test.js"), "it('REQ-INV-NEW-1', () => { expect(1).toBe(1); });\n");
  assert.equal(sdd(dir, ["check", "--stage", "verify"]).status, 0);
  const impl = sdd(dir, ["check", "--stage", "impl", "--format", "json"]);
  assert.equal(impl.status, 0, impl.stdout);
  assert.match(impl.stdout, /TRACEABILITY_SCENARIO/);
});

test("resolveBaseRev falls back to origin/main when local main is missing", () => {
  const bare = bareRemote();
  const local = tempRepo();
  prepareRepo(local);
  addOrigin(local, bare);
  pushOrigin(local, "main");
  const clone = cloneRepo(bare, ["--branch", "main"]);
  git(["branch", "-m", "main", "feature"], clone);
  git(["update-ref", "-d", "refs/heads/main"], clone);
  assert.notEqual(git(["rev-parse", "--verify", "main"], clone).status, 0);
  assert.equal(git(["rev-parse", "--verify", "origin/main"], clone).status, 0);
  const resolved = resolveBaseRev(clone, "main", (cwd, args) => git(args, cwd));
  assert.ok(resolved);
});

test("staticRules runs via origin/main when local main is missing", () => {
  const bare = bareRemote();
  const local = tempRepo();
  prepareRepo(local);
  git(["checkout", "-b", "invoice-reissue"], local);
  writeInvoiceIssue(local);
  writeVerification(local, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  assert.equal(sdd(local, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  const config = JSON.parse(read(local, "sdd.config.json"));
  config.staticRules = { forbidden: [".only("] };
  fs.writeFileSync(path.join(local, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  fs.mkdirSync(path.join(local, "test"), { recursive: true });
  fs.writeFileSync(path.join(local, "test/invoice.test.js"), "it('REQ-INV-NEW-1', () => { expect(1).toBe(1); });\n");
  commitAll(local, "feature: base");
  fs.appendFileSync(path.join(local, "test/invoice.test.js"), "it.only('bad', () => {});\n");
  commitAll(local, "test: add only");
  addOrigin(local, bare);
  pushOrigin(local, "main");
  pushOrigin(local, "invoice-reissue");
  const ci = cloneRepo(bare, ["--branch", "invoice-reissue"]);
  git(["update-ref", "-d", "refs/heads/main"], ci);
  assert.notEqual(git(["rev-parse", "--verify", "main"], ci).status, 0);
  const impl = sdd(ci, ["check", "--stage", "impl", "--issue", "invoice-reissue", "--base", "main"]);
  assert.match(impl.stdout, /STATIC_FORBIDDEN/);
  assert.doesNotMatch(impl.stdout, /BASE_REF_UNRESOLVED/);
});

test("unresolved base ref emits BASE_REF_UNRESOLVED for staticRules", () => {
  const dir = tempRepo();
  prepareRepo(dir);
  git(["checkout", "-b", "invoice-reissue"], dir);
  writeInvoiceIssue(dir);
  writeVerification(dir, "invoice-reissue", { commands: ["node -e \"process.exit(0)\""] });
  assert.equal(sdd(dir, ["check", "--stage", "verify", "--issue", "invoice-reissue"]).status, 0);
  const config = JSON.parse(read(dir, "sdd.config.json"));
  config.staticRules = { forbidden: [".only("] };
  fs.writeFileSync(path.join(dir, "sdd.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  git(["update-ref", "-d", "refs/heads/main"], dir);
  git(["update-ref", "-d", "refs/remotes/origin/main"], dir);
  const impl = sdd(dir, ["check", "--stage", "impl", "--issue", "invoice-reissue", "--base", "main"]);
  assert.match(impl.stdout, /BASE_REF_UNRESOLVED/);
});

test("staticRules config diagnostics and sdd.config.json self-scan exclusion", () => {
  const diags = [];
  validateStaticRulesConfig({
    staticRules: {
      forbidden: ["/[/"],
      allow: [{ pattern: ".only(", file: "x.js" }],
    },
  }, diags);
  assert.ok(diags.some((item) => item.rule === "STATIC_CONFIG" && /regex/i.test(item.message)));
  assert.ok(diags.some((item) => item.rule === "STATIC_CONFIG" && /reason/i.test(item.message)));
  const configOnlyDiags = [];
  const configRel = "sdd.config.json";
  const pathFilter = (rel) => rel !== configRel;
  validateAddedLinesStaticRules(
    [{ rel: configRel, line: 2, text: '.only("' }].filter((item) => pathFilter(item.rel)),
    { staticRules: { forbidden: [".only("] } },
    configOnlyDiags,
  );
  assert.equal(configOnlyDiags.length, 0);
  const hintDiags = [];
  validateAddedLinesStaticRules(
    [{ rel: "test/a.js", line: 1, text: "it.only('x', () => {});" }],
    { staticRules: { forbidden: [{ pattern: ".only(", hint: "remove focused tests before merge" }] } },
    hintDiags,
  );
  assert.match(hintDiags[0].message, /remove focused tests/);
});