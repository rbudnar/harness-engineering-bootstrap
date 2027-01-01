import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ruleReviewNeeded } from './rule-lookup.mjs';

const planner = fileURLToPath(new URL('./harness-bootstrap-plan.mjs', import.meta.url));
const fixtures = fileURLToPath(new URL('../test/fixtures/rule-lookup/', import.meta.url));

function repository(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'heb-rules-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  cpSync(fixtures, cwd, { recursive: true });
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
  const result = lookup(cwd, join('go', 'retry.go'), join('go', 'retry_test.go'), 'python/total.py', 'deps.lock');
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split('\n').sort(), [
    'Keep the trade-off under review. (docs/decisions.md:1, held by reviewer)',
    'Reject negative quantities. (python/test_total.py:5, held by test)',
    'Retry a failed operation at most once. (go/retry_test.go:5, held by test)',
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
