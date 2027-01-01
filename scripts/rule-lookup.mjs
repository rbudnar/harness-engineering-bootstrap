import { spawnSync } from 'node:child_process';

const marker = '^[[:space:][:punct:]]*(RULE|COVERS|WHY):';

export function ruleGit(cwd, args, emptyStatus) {
  const result = spawnSync('git', ['--no-replace-objects', ...args], {
    cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 30_000,
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  if (result.error || (result.status !== 0 && result.status !== emptyStatus)) {
    throw new Error(`git ${args[0]}: ${result.error?.message ?? (result.stderr.trim() || `exit ${result.status}`)}`);
  }
  return result.stdout;
}

function decisionRecord(file) {
  return file === 'docs/decisions.md' || (file.startsWith('docs/adr/') && file.endsWith('.md'));
}

function folder(file) {
  return file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '.';
}

function repoPath(value) {
  const path = value.replace(/^\.\//, '').replace(/\/$/, '') || '.';
  if (!value || /^[a-z]:|^\//i.test(value) || path.split('/').some((part) => part === '..' || !part)) {
    throw new Error(`Expected a repository-relative path: ${value}`);
  }
  return path;
}

function readRules(root, revision) {
  const tree = revision ? [revision] : [];
  const matches = ruleGit(root, ['grep', '-n', '-z', '-I', '-E', '-e', marker, ...tree, '--'], 1);
  const rules = [];
  let tracked;
  let lastLine = 0;
  for (const [, source, number, contents] of matches.matchAll(/([^\0]+)\0(\d+)\0([^\n]*)\n/g)) {
    const file = revision ? source.slice(revision.length + 1) : source;
    const line = Number(number);
    const [, kind, raw] = contents.trimEnd().match(/^[\s\p{P}\p{S}]*(RULE|COVERS|WHY):(.*)$/u);
    const value = raw.trim().replace(/\s*(?:\*\/|-->)$/, '').trim();
    const previous = rules.at(-1);
    if (kind === 'RULE') {
      if (!value) throw new Error(`${file}:${line}: Empty RULE`);
      rules.push({ file, line, sentence: value, reviewer: decisionRecord(file), scopes: [] });
    } else if (kind === 'COVERS') {
      if (previous?.file !== file || line !== lastLine + 1) {
        throw new Error(`${file}:${line}: COVERS must follow its RULE`);
      }
      const scope = repoPath(value);
      tracked ??= trackedPaths(root, revision);
      if (!tracked.has(scope)) throw new Error(`${file}:${line}: COVERS ${scope} matches nothing`);
      previous.scopes.push(scope);
    }
    lastLine = kind === 'WHY' && (previous?.file !== file || line !== lastLine + 1) ? 0 : line;
  }
  for (const rule of rules) {
    if (rule.scopes.length) continue;
    if (rule.reviewer) throw new Error(`${rule.file}:${rule.line}: Decision RULE needs COVERS`);
    rule.scopes.push(folder(rule.file));
  }
  return rules;
}

function trackedPaths(root, revision) {
  const args = revision ? ['ls-tree', '-r', '--name-only', '-z', revision] : ['ls-files', '-z'];
  const paths = new Set(['.']);
  for (const file of ruleGit(root, args).split('\0').filter(Boolean)) {
    paths.add(file);
    for (let dir = folder(file); !paths.has(dir); dir = folder(dir)) paths.add(dir);
  }
  return paths;
}

function covers(rule, paths) {
  return paths.some((path) => rule.scopes.some((scope) => (
    scope === '.' || path === scope || path.startsWith(`${scope}/`) || scope.startsWith(`${path}/`)
  )));
}

export function lookupRules(cwd, paths) {
  const root = ruleGit(cwd, ['rev-parse', '--show-toplevel']).trimEnd();
  const queries = paths.map((path) => repoPath(process.platform === 'win32' ? path.replaceAll('\\', '/') : path));
  const found = readRules(root).filter((rule) => covers(rule, queries) || queries.includes(rule.file));
  return found.map(({ file, line, sentence, reviewer }) => (
    `${sentence} (${file}:${line}, held by ${reviewer ? 'reviewer' : 'test'})`
  ));
}

export function ruleReviewNeeded(root, base, head) {
  const fork = ruleGit(root, ['merge-base', base, head]).trim();
  const paths = ruleGit(root, ['diff', '--name-only', '-z', '--no-renames', '--no-ext-diff', fork, head, '--'])
    .split('\0').filter(Boolean);
  const changed = new Set(paths);
  const rules = [...readRules(root, fork), ...readRules(root, head)];
  return paths.some(decisionRecord) || rules.some((rule) => (
    changed.has(rule.file) || (rule.reviewer && covers(rule, paths))
  ));
}
