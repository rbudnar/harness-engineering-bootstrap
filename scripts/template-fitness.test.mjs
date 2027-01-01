import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('rejects an AGENTS.md that is one line too long', (t) => {
  const copy = mkdtempSync(resolve(tmpdir(), 'heb-fitness-'));
  t.after(() => rmSync(copy, { recursive: true, force: true }));
  for (const file of execFileSync('git', ['-C', repoRoot, 'ls-files', '--', ':!test'], { encoding: 'utf8' }).split('\n').filter(Boolean)) {
    mkdirSync(dirname(resolve(copy, file)), { recursive: true });
    copyFileSync(resolve(repoRoot, file), resolve(copy, file));
  }
  const fitness = () => spawnSync(process.execPath, [resolve(copy, 'scripts/template-fitness.mjs')], { encoding: 'utf8' });

  writeFileSync(resolve(copy, 'AGENTS.md'), '# Rules\n' + '- rule\n'.repeat(79));
  assert.equal(fitness().status, 0, fitness().stderr);

  writeFileSync(resolve(copy, 'AGENTS.md'), '# Rules\n' + '- rule\n'.repeat(80));
  const tooLong = fitness();
  assert.equal(tooLong.status, 1);
  assert.match(tooLong.stdout + tooLong.stderr, /AGENTS\.md has 81 lines; limit is 80/);
});
