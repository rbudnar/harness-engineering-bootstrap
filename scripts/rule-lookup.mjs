import { spawnSync } from 'node:child_process';
import { posix } from 'node:path';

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
  return /(?:^|\/)docs\/(?:decisions\.md|adrs?\/.+\.md)$/.test(file);
}

function folder(file) {
  return file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '.';
}

function testOnlyFolder(file) {
  return folder(file).split('/').some((part) => /^(?:tests?|__tests__|specs?|e2e)$/i.test(part) || /[a-z]Tests?$/.test(part));
}

function repoPath(value) {
  const path = value.replace(/^\.\//, '').replace(/\/$/, '') || '.';
  if (!value || /^[a-z]:|^\//i.test(value) || path.split('/').some((part) => part === '..' || !part)) {
    throw new Error(`Expected a repository-relative path: ${value}`);
  }
  return path;
}

function queryPath(prefix, value) {
  const raw = process.platform === 'win32' ? value.replaceAll('\\', '/') : value;
  if (!raw || /^[a-z]:|^\//i.test(raw)) throw new Error(`Expected a repository-relative path: ${value}`);
  return repoPath(posix.normalize(`${prefix}${raw}`));
}

function readRules(root, revision) {
  const tree = revision ? [revision] : [];
  const matches = ruleGit(root, ['grep', '-n', '-z', '-I', '-E', '-e', marker, ...tree, '--'], 1);
  const rules = [];
  const errors = [];
  const errorFiles = new Set();
  const fail = (file, line, message) => {
    errors.push(`${file}:${line}: ${message}`);
    errorFiles.add(file);
  };
  let tracked;
  let active = null;
  let lastLine = 0;
  for (const [, source, number, contents] of matches.matchAll(/([^\0]+)\0(\d+)\0([^\n]*)\n/g)) {
    const file = revision ? source.slice(revision.length + 1) : source;
    const line = Number(number);
    const [, kind, raw] = contents.trimEnd().match(/^[\s\p{P}\p{S}]*(RULE|COVERS|WHY):(.*)$/u);
    const value = raw.trim().replace(/\s*(?:\*\/|-->)$/, '').trim();
    if (kind === 'RULE') {
      if (!value) {
        active = null;
        lastLine = 0;
        continue;
      }
      active = { file, line, sentence: value, reviewer: decisionRecord(file), scopes: [], explicit: false };
      rules.push(active);
      lastLine = line;
    } else if (active?.file === file && line === lastLine + 1) {
      if (kind === 'COVERS') {
        active.explicit = true;
        try {
          const scope = repoPath(value);
          tracked ??= trackedPaths(root, revision);
          if (!tracked.has(scope)) fail(file, line, `COVERS ${scope} matches nothing`);
          else active.scopes.push(scope);
        } catch (error) {
          fail(file, line, error.message);
        }
      }
      lastLine = line;
    } else {
      active = null;
      lastLine = 0;
    }
  }
  const valid = [];
  for (const rule of rules) {
    if (!rule.scopes.length && !rule.explicit) {
      if (rule.reviewer || testOnlyFolder(rule.file)) {
        fail(rule.file, rule.line, `${rule.reviewer ? 'Decision' : 'Test-folder'} RULE needs explicit scope; add COVERS:`);
        continue;
      }
      rule.scopes.push(folder(rule.file));
    }
    if (rule.scopes.length) valid.push(rule);
  }
  return { rules: valid, errors, errorFiles };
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
    path === '.' || scope === '.' || path === scope || path.startsWith(`${scope}/`) || scope.startsWith(`${path}/`)
  )));
}

function formatRule({ file, line, sentence, reviewer }, removed = false) {
  return `${sentence} (${file}:${line}, held by ${reviewer ? 'reviewer' : 'test'}${removed ? ', removed from base' : ''})`;
}

export function lookupRules(cwd, paths, { base } = {}) {
  const [root, prefix = ''] = ruleGit(cwd, ['rev-parse', '--show-toplevel', '--show-prefix']).split(/\r?\n/);
  const queries = paths.map((path) => queryPath(prefix, path));
  const current = readRules(root);
  const matches = (rule) => covers(rule, queries)
    || queries.some((query) => rule.file === query || rule.file.startsWith(`${query}/`));
  const found = current.rules.filter(matches);
  const output = found.map((rule) => formatRule(rule));
  if (base) {
    if (base.startsWith('-')) throw new Error(`Invalid base revision: ${base}`);
    const fork = ruleGit(root, ['merge-base', base, 'HEAD']).trim();
    const present = new Set(found.map((rule) => `${rule.file}\0${rule.sentence}`));
    for (const rule of readRules(root, fork).rules) {
      if (matches(rule) && !present.has(`${rule.file}\0${rule.sentence}`)) {
        output.push(formatRule(rule, true));
      }
    }
  }
  return { rules: output, errors: current.errors };
}

export function ruleReviewNeeded(root, base, head) {
  const fork = ruleGit(root, ['merge-base', base, head]).trim();
  const paths = ruleGit(root, ['diff', '--name-only', '-z', '--no-renames', '--no-ext-diff', fork, head, '--'])
    .split('\0').filter(Boolean);
  const changed = new Set(paths);
  const headRules = readRules(root, head);
  if (headRules.errors.length) throw new Error(headRules.errors.join('\n'));
  const forkRules = readRules(root, fork);
  const rules = [...forkRules.rules, ...headRules.rules];
  return paths.some(decisionRecord)
    || [...forkRules.errorFiles].some((file) => changed.has(file))
    || rules.some((rule) => changed.has(rule.file) || (rule.reviewer && covers(rule, paths)));
}
