import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ruleReviewNeeded } from './rule-lookup.mjs';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const planner = fileURLToPath(new URL('./harness-bootstrap-plan.mjs', import.meta.url));
const fixtures = fileURLToPath(new URL('../test/fixtures/rule-lookup/', import.meta.url));

function repository(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'heb-rules-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(fixtures, join(cwd, 'test/fixtures/rule-lookup'), { recursive: true });
  mkdirSync(join(cwd, 'go'));
  writeFileSync(join(cwd, 'go/retry.go'), 'package retry\n');
  writeFileSync(join(cwd, 'go/retry_test.go'), 'package retry\n// RULE: Retry a failed operation at most once.\n');
  mkdirSync(join(cwd, 'docs'));
  writeFileSync(join(cwd, 'deps.lock'), 'locked\n');
  writeFileSync(join(cwd, 'docs/decisions.md'), 'RULE: Keep the trade-off under review.\nCOVERS: deps.lock\n');
  execFileSync('git', ['init', '-q'], { cwd });
  execFileSync('git', ['-c', 'core.autocrlf=false', 'add', '.'], { cwd });
  return cwd;
}

function lookup(cwd, ...paths) {
  return spawnSync(process.execPath, [planner, '--repo', cwd, 'rules', ...paths], { encoding: 'utf8' });
}

function commit(cwd) {
  execFileSync('git', ['-c', 'core.autocrlf=false', 'add', '-A'], { cwd });
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'core.hooksPath=.git/hooks', '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture'], { cwd });
  return execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
}

test('lookup finds Go, Python and a judgment rule on a lock file once each', (t) => {
  const cwd = repository(t);
  const result = lookup(
    cwd,
    join('test', 'fixtures', 'rule-lookup', 'go', 'retry.go'),
    join('test', 'fixtures', 'rule-lookup', 'go', 'retry_test.go'),
    'test/fixtures/rule-lookup/python/total.py',
    'deps.lock',
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n').sort(), [
    'Keep the trade-off under review. (docs/decisions.md:1, held by reviewer)',
    'Reject negative quantities. (test/fixtures/rule-lookup/python/test_total.py:5, held by test)',
    'Retry a failed operation at most once. (test/fixtures/rule-lookup/go/retry_test.go:5, held by test)',
  ]);
});

test('lookup explains zero and ignores untracked checks and sibling folders', (t) => {
  const cwd = repository(t);
  writeFileSync(join(cwd, 'noise.txt'), 'RULE: Ignore this untracked check.\nCOVERS: .\n');
  const result = lookup(cwd, 'golang/new.go');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), '0 registered rules');
});

test('lookup rejects a stale explicit scope even on an unrelated query', (t) => {
  const cwd = repository(t);
  writeFileSync(join(cwd, 'docs/decisions.md'), 'RULE: Keep the trade-off under review.\nCOVERS: missing.lock\n');
  const result = lookup(cwd, 'go/retry.go');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /docs\/decisions\.md:2.*missing\.lock.*matches nothing/);
});

test('ordinary code changes need no rule review when only a test-held rule covers them', (t) => {
  const cwd = repository(t);
  const base = commit(cwd);
  writeFileSync(join(cwd, 'go/retry.go'), 'package retry\n// ordinary code change\n');
  assert.equal(ruleReviewNeeded(cwd, base, commit(cwd)), false);
});

test('rule review ignores rule changes made only on the newer base', (t) => {
  const cwd = repository(t);
  const fork = commit(cwd);
  writeFileSync(join(cwd, 'go/retry.go'), 'package retry\n// ordinary code change\n');
  const head = commit(cwd);
  execFileSync('git', ['checkout', '-q', '--detach', fork], { cwd });
  writeFileSync(join(cwd, 'docs/decisions.md'), 'RULE: Updated only on base.\nCOVERS: deps.lock\n');
  const newerBase = commit(cwd);
  assert.equal(ruleReviewNeeded(cwd, newerBase, head), false);
});

test('a touched judgment scope and a removed rule check each need rule review', (t) => {
  const cwd = repository(t);
  const base = commit(cwd);
  writeFileSync(join(cwd, 'deps.lock'), 'new lock content\n');
  const locked = commit(cwd);
  assert.equal(ruleReviewNeeded(cwd, base, locked), true);
  rmSync(join(cwd, 'go/retry_test.go'));
  assert.equal(ruleReviewNeeded(cwd, locked, commit(cwd)), true);
});

test('lookup ignores stray COVERS, stray WHY, and empty RULE, and reports one bad block without hiding other rules', (t) => {
  const cwd = repository(t);
  writeFileSync(join(cwd, 'config.yml'), 'RULE:\n');
  writeFileSync(join(cwd, 'README.md'), 'COVERS: everything\nWHY: stray note\n');
  execFileSync('git', ['-c', 'core.autocrlf=false', 'add', '.'], { cwd });

  const clean = lookup(cwd, 'go/retry.go');
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /Retry a failed operation at most once\./);

  writeFileSync(join(cwd, 'docs/decisions.md'), 'RULE: Keep the trade-off under review.\nCOVERS: missing.lock\n');
  const partial = lookup(cwd, 'go/retry.go');
  assert.equal(partial.status, 1);
  assert.match(partial.stderr, /docs\/decisions\.md:2.*missing\.lock.*matches nothing/);
  assert.match(partial.stdout, /Retry a failed operation at most once\. \(go\/retry_test\.go:2, held by test\)/);
});

test('lookup supports dot, cwd-relative paths, package and plural ADR paths, and --base removals', (t) => {
  const cwd = repository(t);
  mkdirSync(join(cwd, 'docs/adrs'), { recursive: true });
  mkdirSync(join(cwd, 'packages/api/docs/adrs'), { recursive: true });
  mkdirSync(join(cwd, 'packages/api/src'), { recursive: true });
  writeFileSync(join(cwd, 'docs/adrs/001.md'), 'RULE: Plural ADR applies.\nCOVERS: deps.lock\n');
  writeFileSync(join(cwd, 'packages/api/src/pay.ts'), 'export const pay = 1;\n');
  writeFileSync(join(cwd, 'packages/api/docs/adrs/001.md'), 'RULE: Package ADR applies.\nCOVERS: packages/api/src/pay.ts\n');
  const base = commit(cwd);

  const all = lookup(cwd, '.');
  assert.equal(all.status, 0, all.stderr);
  assert.match(all.stdout, /Retry a failed operation at most once\./);
  assert.match(all.stdout, /Plural ADR applies\. \(docs\/adrs\/001\.md:1, held by reviewer\)/);
  assert.match(all.stdout, /Package ADR applies\. \(packages\/api\/docs\/adrs\/001\.md:1, held by reviewer\)/);

  const subdir = spawnSync(process.execPath, [planner, 'rules', 'src/pay.ts'], {
    cwd: join(cwd, 'packages/api'),
    encoding: 'utf8',
  });
  assert.equal(subdir.status, 0, subdir.stderr);
  assert.equal(subdir.stdout.trim(), 'Package ADR applies. (packages/api/docs/adrs/001.md:1, held by reviewer)');

  writeFileSync(join(cwd, 'packages/api/src/pay.ts'), 'export const pay = 2;\n');
  assert.equal(ruleReviewNeeded(cwd, base, commit(cwd)), true);

  rmSync(join(cwd, 'go/retry_test.go'));
  commit(cwd);
  const removed = lookup(cwd, '--base', base, 'go/retry.go');
  assert.equal(removed.status, 0, removed.stderr);
  assert.match(removed.stdout, /Retry a failed operation at most once\. \(go\/retry_test\.go:2, held by test, removed from base\)/);
});

test('lookup rejects a RULE without COVERS in test-only folders with add COVERS:', (t) => {
  const cwd = repository(t);
  for (const [file, content] of [
    ['src/test/java/RetryTest.java', '// RULE: Java retry limit.\n'],
    ['tests/test_billing.py', '# RULE: Python billing rule.\n'],
    ['src/__tests__/billing.test.js', '// RULE: JS billing rule.\n'],
    ['spec/billing_spec.rb', '# RULE: Ruby billing rule.\n'],
    ['app/src/androidTest/RetryTest.kt', '// RULE: Android retry limit.\n'],
  ]) {
    mkdirSync(join(cwd, file, '..'), { recursive: true });
    writeFileSync(join(cwd, file), content);
  }
  execFileSync('git', ['-c', 'core.autocrlf=false', 'add', '.'], { cwd });

  const result = lookup(cwd, '.');
  assert.equal(result.status, 1);
  for (const file of [
    'src/test/java/RetryTest.java',
    'tests/test_billing.py',
    'src/__tests__/billing.test.js',
    'spec/billing_spec.rb',
    'app/src/androidTest/RetryTest.kt',
  ]) {
    assert.match(result.stderr, new RegExp(`${file.replaceAll('.', '\\.')}:1.*add COVERS:`));
  }
});

test('template-fitness workflow carries a RULE marker and template documents marking runners and shared helpers', () => {
  const workflowLookup = lookup(repoRoot, '.github/workflows/template-fitness.yml');
  assert.equal(workflowLookup.status, 0, workflowLookup.stderr);
  assert.match(workflowLookup.stdout, /\.github\/workflows\/template-fitness\.yml:\d+/);

  const template = readFileSync(join(repoRoot, 'templates/Harness Engineering Bootstrap.md'), 'utf8');
  assert.match(template, /test runner, workflow, or shared test helper that a rule depends on carries `RULE:` too/i);
});

test('template AGENTS.md puts lookup in Context Loading, places cause proof in change description, and documents human review tags once in review part and skill', () => {
  const template = readFileSync(join(repoRoot, 'templates/Harness Engineering Bootstrap.md'), 'utf8');
  const agents = readFileSync(join(repoRoot, 'AGENTS.md'), 'utf8');
  const skill = readFileSync(join(repoRoot, 'templates/skills/decision-check/SKILL.md'), 'utf8');

  const contextLoading = template.slice(
    template.indexOf('## Context Loading'),
    template.indexOf('## Missing Context'),
  );
  assert.match(contextLoading, /rule lookup/i);
  assert.match(contextLoading, /<[^>]+>.*<paths\.\.\.>/);

  assert.match(template, /Prove the cause in the change description before removing/);
  assert.match(agents, /Prove the cause in the change description before removing/);
  assert.match(skill, /change description/);

  const reviewSection = template.slice(
    template.indexOf('## Code Review Rules'),
    template.indexOf('```\n\n### `CLAUDE.md`'),
  );
  assert.match(reviewSection, /--base/);
  for (const tag of ['Rule review: clean', 'Rule review: blocked', 'Rule review: loosened']) {
    assert.equal(template.split(tag).length - 1, 1, `expected ${tag} once in template`);
    assert.match(reviewSection, new RegExp(tag));
    assert.equal(skill.split(tag).length - 1, 1, `expected ${tag} once in skill`);
  }
});
