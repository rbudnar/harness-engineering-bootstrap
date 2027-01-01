#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const currentScript = fileURLToPath(import.meta.url);
export const repoRoot = resolve(dirname(currentScript), '..');

const ignoredDirectories = new Set([
  '.git',
  '.hg',
  '.svn',
  '.yarn',
  'node_modules',
  'dist',
  'build',
  'coverage',
  '.next',
  '.nuxt',
  '.cache',
  '.parcel-cache',
  '.turbo',
  '.venv',
  'venv',
  '__pycache__',
  '.pytest_cache',
  '.mypy_cache',
]);

const alwaysOnFileNames = new Set(['AGENTS.md', 'CLAUDE.md', 'GEMINI.md']);

const requiredMetadataFields = [
  'status',
  'owner',
  'source_of_truth',
  'last_reviewed',
  'review_after',
  'provenance',
];

const optionalMetadataFields = [
  'supersedes',
  'superseded_by',
];

const statusValues = new Set(['active', 'draft', 'deprecated', 'superseded']);
const bodyMetadataFields = new Set([...requiredMetadataFields, ...optionalMetadataFields]);
const decisionIdPattern = /(?:ADR-|D-?)\d+/.source;
const decisionHeadingPattern = new RegExp('^ {0,3}#{1,6}[ \\t]+((' + decisionIdPattern + ')(?=[ \\t:–—-]|$).*)');
const decisionFilenamePattern = /^(?:.*\/)?(?:adrs?|decisions?)\/(?:[^/]+\/)*((?:ADR-|D-?)?\d+(?!-\d\d-\d\d))(?:-[^/]+)?\.[mM][dD]$/;
const decisionPlacePattern = /^(?!(?:.*\/)?(?:fixtures?|templates?|vendor)\/)(?:.*\/)?(?:adrs?|decisions?)(?:\/.*)?\.md$/i;
const decisionIndexPattern = /(?:^|\/)(?:index|readme|decisions?)\.md$/i;
const inactivePattern = /^\W*(?:proposed|draft|deprecated|superseded|rejected)\b/i;
// The whole value is the literal, so an expression that only starts with it does not match.
const switchedOffPattern = /^(["']?)(?:if\1\s*:[\s"']*(?:\$\{\{\s*)?false|continue-on-error\1\s*:[\s"']*(?:\$\{\{\s*)?true)(?:\s*\}\})?["']?(?:\s+#.*)?\s*$/i;
const guardDebtFile = 'docs/decision-guard-debt.txt';
const checkGuardPattern = /^`([^`]+)` runs as `([^`]+)` in `([^`]+)`, blocks (?:merge as `([^`]+)`|release); seen failing on\b:?(.*)$/i;

export function runDoctor(options = {}) {
  const root = resolve(options.repo ?? process.cwd());
  const asOf = parseDateOnly(options.date ?? today());
  if (!asOf) throw new Error(`Invalid audit date: ${options.date}`);
  const files = listRepositoryFiles(root);
  const targetSets = buildRepositoryTargetSets(files);
  const markdownFiles = files.filter((file) => extname(file).toLowerCase() === '.md');
  const alwaysOnFiles = listAlwaysOnAuditFiles(files);
  const linkFiles = [...new Set([...markdownFiles, ...alwaysOnFiles])].sort();
  const warnings = [];
  const observations = [];

  if (!linkFiles.length) {
    warnings.push({
      code: 'nothing-audited',
      path: '.',
      message: 'no Markdown or always-on instruction files were found, so nothing was checked.',
      action: 'Check the --repo path, or add the harness files before relying on this audit.',
    });
  }
  checkRequiredRoutes({ root, files, warnings, observations });
  checkDecisionMemory({ root, files, warnings });
  checkMarkdownLinks({ root, markdownFiles: linkFiles, targetSets, warnings });
  checkDurableMetadata({ root, markdownFiles, warnings, asOf });
  checkAlwaysOnLeakage({ root, files: alwaysOnFiles, warnings });
  checkDuplicateAlwaysOnGuidance({ root, files: alwaysOnFiles, warnings });

  return {
    mode: 'warning',
    repo: root,
    asOf: formatDate(asOf),
    summary: {
      warningCount: warnings.length,
      checkedMarkdownFiles: markdownFiles.length,
      checkedAlwaysOnFiles: alwaysOnFiles.length,
    },
    warnings: sortFindings(warnings),
    observations: observations.sort((left, right) => left.code.localeCompare(right.code)),
  };
}

export function parseArgs(argv = process.argv.slice(2)) {
  const options = {
    repo: process.cwd(),
    json: false,
    date: today(),
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--json') {
      options.json = true;
    } else if (arg === '--repo') {
      index += 1;
      if (!argv[index]) throw new Error('--repo requires a path');
      options.repo = argv[index];
    } else if (arg === '--date') {
      index += 1;
      if (!argv[index]) throw new Error('--date requires YYYY-MM-DD');
      options.date = argv[index];
    } else if (arg === '--decision-gate') {
      index += 1;
      if (!argv[index] || argv[index].startsWith('-')) throw new Error('--decision-gate requires a base ref, such as origin/main');
      options.decisionGate = argv[index];
    } else if (arg === '--required-on') {
      index += 1;
      if (!argv[index] || argv[index].startsWith('-')) throw new Error('--required-on requires a branch name, such as main');
      options.requiredOn = argv[index];
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (options.requiredOn && !options.decisionGate) throw new Error('--required-on needs --decision-gate');
  return options;
}

function main() {
  let options;
  try {
    options = parseArgs();
  } catch (error) {
    console.error(error.message);
    console.error(helpText());
    process.exitCode = 2;
    return;
  }

  if (options.help) {
    console.log(helpText());
    return;
  }

  if (!statSync(options.repo, { throwIfNoEntry: false })?.isDirectory()) {
    console.error(`--repo is not an existing directory: ${options.repo}`);
    process.exitCode = 2;
    return;
  }

  if (options.decisionGate) {
    runGateCommand(options);
    return;
  }

  const report = runDoctor(options);
  if (options.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(renderTextReport(report));
}

// Exit 1 is a breach. Exit 2 means that the gate could not look: retry, or fix the checkout.
function runGateCommand({ repo, decisionGate: base, requiredOn }) {
  try {
    let { failures, summary } = runDecisionGate({ repo, base });
    if (requiredOn && !failures.length) {
      ({ failures } = runDecisionGate({ repo, base, requiredChecks: requiredCheckNames((path) => askGitHub(repo, path), requiredOn) }));
    }
    console.log(['Decision gate', ...summary, ...failures.map((failure) => `FAIL: ${failure}`)].join('\n'));
    console.log(`Guards are declared, not proven${requiredOn ? '' : ', and nobody asked the host whether it requires their statuses'}.`);
    process.exitCode = failures.length ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}

function helpText() {
  return [
    'Usage: node scripts/harness-doctor.mjs [--repo <path>] [--date YYYY-MM-DD] [--json] [--decision-gate <base-ref> [--required-on <branch>]]',
    '',
    'Warning-mode audit for load-bearing harness memory surfaces.',
    'Reports freshness, metadata, route, link, duplicate-guidance, and always-on leakage warnings.',
    'The command exits 0 when warnings are present; reserve failure promotion for a later low-noise audit cycle.',
    '',
    '--decision-gate runs only the decision guard check against the base branch and exits 1 on any problem.',
    '--required-on also asks GitHub whether each status that a guard names is required to merge into that branch.',
  ].join('\n');
}

export function renderTextReport(report) {
  const lines = [
    'Harness doctor audit',
    '====================',
    `Mode: ${report.mode}`,
    `Repo: ${report.repo}`,
    `As of: ${report.asOf}`,
    '',
    'Summary:',
    `- Warnings: ${report.summary.warningCount}`,
    `- Markdown files checked: ${report.summary.checkedMarkdownFiles}`,
    `- Always-on files checked: ${report.summary.checkedAlwaysOnFiles}`,
  ];

  if (report.observations.length) {
    lines.push('', 'Observations:');
    for (const observation of report.observations) {
      lines.push(`- [${observation.code}] ${observation.message}`);
    }
  }

  if (!report.warnings.length) {
    lines.push('', 'OK: no actionable warnings.');
    return lines.join('\n');
  }

  lines.push('', 'Warnings:');
  for (const warning of report.warnings) {
    const location = warning.line ? `${warning.path}:${warning.line}` : warning.path;
    lines.push(`- [${warning.code}] ${location} - ${warning.message}`);
    if (warning.action) lines.push(`  Action: ${warning.action}`);
  }

  return lines.join('\n');
}

function checkRequiredRoutes({ root, files, warnings, observations }) {
  const routeDirs = [
    {
      dir: 'docs/data-contracts',
      index: 'docs/data-contracts/INDEX.md',
      code: 'missing-data-contract-index',
      message: 'data contracts exist without docs/data-contracts/INDEX.md.',
      action: 'Add the index route or remove untriggered contract files.',
    },
    {
      dir: 'docs/repo-contracts',
      index: 'docs/repo-contracts/INDEX.md',
      code: 'missing-repo-contract-index',
      message: 'repo contracts exist without docs/repo-contracts/INDEX.md.',
      action: 'Add the index route or remove untriggered contract files.',
    },
    {
      dir: 'docs/adr',
      index: 'docs/adr/INDEX.md',
      code: 'missing-adr-index',
      message: 'split ADR files exist without docs/adr/INDEX.md.',
      action: 'Add the index route before relying on split decision memory.',
    },
    {
      dir: 'docs/adrs',
      index: 'docs/adrs/INDEX.md',
      code: 'missing-adrs-index',
      message: 'split ADR files exist without docs/adrs/INDEX.md.',
      action: 'Add the index route before relying on split decision memory.',
    },
  ];

  for (const route of routeDirs) {
    const dirFiles = files.filter((file) => file.startsWith(`${route.dir}/`) && extname(file).toLowerCase() === '.md');
    const nonIndexFiles = dirFiles.filter((file) => file !== route.index);
    if (!nonIndexFiles.length) continue;
    observations.push({
      code: `${route.dir}-count`,
      message: `${route.dir} has ${nonIndexFiles.length} routed artifact(s).`,
    });
    if (!files.includes(route.index)) {
      warnings.push({
        code: route.code,
        path: route.dir,
        message: route.message,
        action: route.action,
      });
      continue;
    }

    const indexText = readText(root, route.index);
    const indexedTargets = new Set(
      extractMarkdownLinks(indexText)
        .map((link) => resolveInternalLinkTarget({ root, fromFile: route.index, href: link.href }))
        .filter(Boolean),
    );
    for (const artifact of nonIndexFiles) {
      if (!indexedTargets.has(artifact)) {
        warnings.push({
          code: 'unindexed-artifact',
          path: artifact,
          message: `load-bearing artifact is not mentioned from ${route.index}.`,
          action: 'Add a compact route in the index or move the file out of the routed artifact directory.',
        });
      }
    }
  }
}

function checkDecisionMemory({ root, files, warnings }) {
  const firstDeclarations = new Map();

  for (const path of files) {
    let declarations;
    if (path === 'docs/decisions.md') {
      declarations = checkDecisionLog({ root, path, warnings });
    } else {
      const id = decisionFilenamePattern.exec(path)?.[1];
      if (!id) continue;
      declarations = [{ id }];
    }

    for (const { id, line } of declarations) {
      const location = line === undefined ? path : path + ':' + line;
      const first = firstDeclarations.get(id);
      if (first === undefined) {
        firstDeclarations.set(id, location);
      } else {
        warnings.push({
          code: 'duplicate-decision-id',
          path,
          ...(line === undefined ? {} : { line }),
          message: 'Decision ID ' + id + ' is declared more than once. First declaration: ' + first + '.',
          action: 'Use a unique ID for each decision and update its references.',
        });
      }
    }
  }
}

function checkDecisionLog({ root, path, warnings }) {
  const text = readText(root, path).replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  if (lines.at(-1) === '') lines.pop();
  if (lines.length > 1_000) {
    warnings.push({
      code: 'decision-log-length',
      path,
      message: 'Decision log has ' + lines.length + ' lines, above the 1,000-line split threshold.',
      action: 'Split decisions or document the temporary gap and keep the compact index.',
    });
  }

  const declarations = decisionHeadings(text);

  // shortcut: plain heading slugs only; revisit if formatted or numbered anchors repeatedly warn.
  if (declarations.length >= 2 && !extractMarkdownLinks(text).some((link) => {
    if (link.isImage || link.line >= declarations[0].line) return false;
    const href = stripMarkdownLinkTitle(link.href).replace(/^<(.*)>$/, '$1');
    const hash = href.indexOf('#');
    if (hash === -1 || !declarations.some(({ slug }) => slug === href.slice(hash + 1))) return false;
    return hash === 0 || resolveInternalLinkTarget({ root, fromFile: path, href }) === path;
  })) {
    warnings.push({
      code: 'decision-log-index',
      path,
      message: 'No in-file decision route recognized before the decision records',
      action: 'Add a compact index with links to decision records before the first record.',
    });
  }
  return declarations;
}

function decisionHeadings(text) {
  const declarations = [];
  for (const { line, lineNumber, inContainer } of visibleMarkdownLines(text)) {
    if (inContainer) continue;
    const heading = line.replace(/[ \t]+#+[ \t]*$/, '');
    const match = decisionHeadingPattern.exec(heading);
    if (!match) continue;
    const [, title, id] = match;
    const slug = title.trimEnd().toLowerCase().replace(/[^\p{L}\p{M}\p{N}_ -]/gu, '').replaceAll(' ', '-');
    declarations.push({ id, line: lineNumber, slug });
  }
  return declarations;
}

// Blocks on decisions that nothing guards. A guard is a declaration: this finds missing ones and literal off switches.
// Whether a check can really fail, fits its rule and runs to the end stays with a reviewer.
export function runDecisionGate({ repo, base, requiredChecks = null }) {
  const root = resolve(repo);
  let baseCommit;
  try {
    baseCommit = gitText(root, ['merge-base', base, 'HEAD']).trim();
  } catch {
    throw new Error(`Cannot compare with ${base}: fetch it with its history first (in CI, a full-depth checkout).`);
  }
  const files = listRepositoryFiles(root);
  const baseFiles = gitText(root, ['ls-tree', '-r', '-z', '--name-only', baseCommit]).split('\0');
  const read = (file) => readText(root, file);
  const readBase = (file) => gitText(root, ['show', `${baseCommit}:./${file}`]);
  const decisions = readDecisions(files, read);
  const baseDecisions = readDecisions(baseFiles, readBase).filter((decision) => decision.active);
  const active = decisions.filter((decision) => decision.active);
  const debt = files.includes(guardDebtFile) ? read(guardDebtFile).split(/\s+/).filter(Boolean) : [];
  const baseDebt = baseFiles.includes(guardDebtFile) && readBase(guardDebtFile).split(/\s+/);
  const failures = decisionIndexProblems({ root, files, read, decisions });
  const adoptable = [];

  for (const { id, path, text, guards, approvals } of active) {
    const before = baseDecisions.find((item) => item.id === id);
    const mayBeListed = before?.text === text && !before.guards.length && (!baseDebt || baseDebt.includes(id));
    if (debt.includes(id)) {
      if (guards.length) failures.push(`${id} has a Guard line: remove ${id} from ${guardDebtFile}.`);
      else if (!mayBeListed) failures.push(`${id} is new or changed, so it needs its own Guard line and cannot be listed in ${guardDebtFile}.`);
    } else if (!guards.length) {
      failures.push(`${id} has no Guard line (${path}).`);
      if (mayBeListed) adoptable.push(id);
    }
    for (const guard of guards) {
      const problem = guardProblem(guard, { files, read, requiredChecks });
      if (problem) failures.push(`${id} ${problem} (${path}).`);
      if (issueOf(guard) && !before?.guards.includes(guard)) requireApproval({ id, path, approvals }, before, 'leaves a part open');
    }
  }
  if (!baseDebt && adoptable.length) {
    failures.push(`First adoption: create ${guardDebtFile} with ${adoptable.join(' ')}. After that the list can only get shorter.`);
  }
  for (const id of debt) {
    if (!active.some((decision) => decision.id === id)) failures.push(`${id} is not an active decision: remove ${id} from ${guardDebtFile}.`);
  }

  for (const before of baseDecisions) {
    const now = decisions.find((decision) => decision.id === before.id);
    const checks = now?.guards.filter((guard) => checkGuardPattern.test(guard));
    const closed = (guard) => issueOf(guard) && checks.some((check) => (
      !before.guards.includes(check) && check.split(issueOf(guard)).slice(1).some((rest) => !/^\d/.test(rest))
    ));
    if (!now) failures.push(`${before.id} was active and is gone. Keep the record and mark it superseded or deprecated.`);
    else if (!now.active) requireApproval(now, before, 'is retired');
    else if (before.guards.some((guard) => !now.guards.includes(guard) && !closed(guard))) requireApproval(now, before, 'loses or changes a guard');
    else if (now.text !== before.text && !checks.length) requireApproval(now, before, 'changes and no check guards it');
  }

  function requireApproval({ id, path, approvals }, before, reason) {
    if (approvals.some((approval) => !before?.approvals.includes(approval) && /\d{4}-\d{2}-\d{2}.*["“].+["”]/.test(approval))) return;
    failures.push(`${id} ${reason}: add "Owner approval: <YYYY-MM-DD>, <where>: "<the owner's words>"" (${path}).`);
  }

  const unguarded = active.filter(({ guards }) => !guards.length).map(({ id }) => id);
  const open = active.flatMap(({ id, guards }) => guards.filter(issueOf).map((guard) => `${id} is still ${guard}`));
  return { failures, summary: [`${active.length} active decisions, ${unguarded.length} without a guard${unguarded.map((id) => ` ${id}`)}`, ...open] };
}

// An index routes to records: each ID and link above the first record needs its own record, and both agree on what is active.
function decisionIndexProblems({ root, files, read, decisions }) {
  const indexes = files.filter((file) => decisionPlacePattern.test(file) && decisionIndexPattern.test(file));
  const problems = decisions.filter(({ unnamed }) => unnamed).map(({ path }) => `${path} holds a decision without an ID. Give it its own heading with an ID.`);
  if (indexes.length && !decisions.length) problems.push('No decision was recognized, so nothing was checked. Give each record an ID such as D-1 or ADR-001.');
  for (const decision of decisions.filter(({ id }) => id)) {
    const first = decisions.find(({ id }) => id === decision.id);
    if (first !== decision) problems.push(`${decision.id} is declared more than once: ${first.path} and ${decision.path}.`);
  }
  for (const path of indexes) {
    const text = read(path);
    const end = decisionHeadings(text)[0]?.line ?? Infinity;
    const routes = extractMarkdownLinks(text).filter(({ href, line }) => href && line < end).map(({ href, line }) => {
      const target = href.startsWith('#') ? path : resolveInternalLinkTarget({ root, fromFile: path, href });
      const records = decisions.filter((item) => item.id && item.path === target);
      return { line, target, record: records.find(({ id }) => `${href.split('#')[1]}-`.toLowerCase().startsWith(`${id}-`.toLowerCase())) ?? (records.length === 1 ? records[0] : null) };
    });
    for (const { target } of routes) {
      if (decisionPlacePattern.test(target) && !files.includes(target)) problems.push(`${path} lists ${target}, but there is no such record.`);
    }
    for (const { line, lineNumber } of visibleMarkdownLines(text)) {
      const [, id, status] = (lineNumber < end && /^\|\s*((?:ADR-|D-?)?\d+)\s*\|\s*([^|]*?)\s*\|/.exec(line)) || [];
      const record = decisions.find((item) => item.id === id);
      const linked = routes.filter((route) => route.line === lineNumber && route.record).map((route) => route.record);
      if (!id) continue;
      if (!record) problems.push(`${path} lists ${id}, but there is no such record.`);
      else if ((record.active ? inactivePattern : /^(?:active|accepted)\b/i).test(status)) problems.push(`${path} calls ${id} "${status}", its record does not.`);
      if (record && linked.length && !linked.includes(record)) problems.push(`${path} links ${id} to another record.`);
    }
  }
  return problems;
}

// GitHub keeps required checks in two places: rulesets and the older branch protection.
export function requiredCheckNames(ask, branch) {
  const name = encodeURIComponent(branch);
  const rules = ask(`rules/branches/${name}?per_page=100`);
  const { protection } = ask(`branches/${name}`);
  return new Set([
    ...rules.flatMap((rule) => rule.type === 'required_status_checks' ? rule.parameters.required_status_checks.map(({ context }) => context) : []),
    ...(protection?.required_status_checks?.contexts ?? []),
  ]);
}

// In CI the event names the repository that receives the change, also for a fork.
function askGitHub(root, path) {
  const url = `repos/${process.env.GITHUB_REPOSITORY || '{owner}/{repo}'}/${path}`;
  const { status, stdout, stderr, error } = spawnSync('gh', ['api', url], { cwd: root, encoding: 'utf8', timeout: 20_000 });
  if (status !== 0) throw new Error(`Could not ask GitHub for ${url}. This is not a breach; run it again. ${stderr || error?.message || ''}`.trim());
  return JSON.parse(stdout);
}

function guardProblem(guard, { files, read, requiredChecks }) {
  const [, kind, reason] = /^(review only|open)\b:?\s*(.*)$/i.exec(guard) ?? [];
  if (kind && /^(?:|<.*>|tbd|todo|none|n\/a|(?:too )?(?:hard|slow) to test)\.?$/i.test(reason)) return 'has a guard without a reason';
  if (kind) return /^open/i.test(kind) && !issueOf(guard) ? 'has an open part without an issue' : null;
  const match = checkGuardPattern.exec(guard);
  if (!match) return 'has a guard that is not in a known form';
  const [, target, command, gate, status, badCase] = match;
  const [check, ...name] = target.split('#');
  for (const file of [check, gate]) {
    if (!files.includes(file)) return `names a guard that is not there: ${file} is not a tracked file`;
    if (/\.(?:md|txt)$/i.test(file)) return `names a guard that cannot fail: ${file} is a document`;
  }
  const runs = (file, wanted) => (/^\.github\/workflows\//.test(file) ? workflowRuns(read(file), wanted) : read(file).split('\n').some((line) => isLive(line, wanted)));
  for (const [file, wanted] of [[check, name.join('#')], [gate, command]]) {
    if (wanted && !runs(file, wanted)) return `names a guard that is missing or switched off: ${file} does not run "${wanted}"`;
  }
  if (status && requiredChecks && !requiredChecks.has(status)) return `names a guard that cannot stop a merge: the host does not require the status "${status}"`;
  return /^\s*(?:|<.*>|tbd|todo)$/i.test(badCase) ? 'does not name the bad case that its check failed on' : null;
}

function issueOf(guard) {
  return /^[Oo]pen\b.*?(#\d+|\b[Ii]ssue \S*\d+|\b[A-Z]+-\d+|https?:\/\/\S+)/.exec(guard)?.[1];
}

function isLive(line, wanted) {
  const [before, after] = line.split(wanted);
  return after !== undefined && !/(?:^|\s)(?:#|\/\/|\*|<!--)|\.(?:skip|todo)\b|\b(?:xit|xtest)\b/.test(before) && !/^\s*\|\|\s*(?:true|:)|\b(?:skip|todo): *true/.test(after);
}

// Reads just enough YAML: the command stands in a run key, and neither its step nor its job is off or allowed to fail.
function workflowRuns(text, command) {
  const lines = text.split(/\r?\n/).filter((line) => /^\s*[^#\s]/.test(line)).map((line) => {
    const [, space, dash = '', body] = /^(\s*)(- +)?(.*)$/.exec(line);
    return { depth: space.length + dash.length, starts: Boolean(dash), body };
  });
  const parent = (at) => lines.findLastIndex(({ depth }, index) => index < at && depth < lines[at].depth);
  const item = (at) => lines.findLastIndex(({ depth, starts }, index) => index <= at && starts && depth === lines[at].depth);
  const keysBeside = (at) => lines.filter(({ depth }, index) => depth === lines[at]?.depth && parent(index) === parent(at) && item(index) === item(at));
  return lines.some(({ body }, at) => {
    if (!isLive(body, command)) return false;
    let run = at;
    while (run >= 0 && !/^(["']?)run\1\s*:/.test(lines[run].body)) run = parent(run);
    return run >= 0 && ![...keysBeside(run), ...keysBeside(parent(run))].some((key) => switchedOffPattern.test(key.body));
  });
}

function readDecisions(files, read) {
  return files.filter((file) => decisionPlacePattern.test(file)).flatMap((path) => {
    if (!decisionIndexPattern.test(path)) return [parseDecision(decisionFilenamePattern.exec(path)?.[1] ?? path.split('/').at(-1).slice(0, -3), path, read(path))];
    if (!/decisions?\.md$/i.test(path)) return [];
    const text = read(path).replace(/\r\n/g, '\n');
    const starts = [{ line: 1 }, ...decisionHeadings(text)];
    return starts.map(({ id, line }, index) => parseDecision(id, path, text.split('\n').slice(line - 1, starts[index + 1]?.line - 1 || undefined).join('\n')))
      .filter(({ id, unnamed }) => id || unnamed);
  });
}

// Each field stands on one line: "Guard: ...", "Owner approval: ...", "Status: ...".
function parseDecision(id, path, text) {
  const fields = { guard: [], 'owner approval': [], status: [] };
  const body = [];
  for (const { line } of visibleMarkdownLines(text.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, ''))) {
    const [, name, value] = /^\s*(?:[-*+]\s+)?\*{0,2}(guard|owner approval|status)(?::\*{0,2}|\*{2}:)\s*(.*?)\s*$/i.exec(line) ?? [];
    if (name) fields[name.toLowerCase()].push(value);
    else body.push(line);
  }
  const status = parseFrontmatter(text)?.fields.status || fields.status[0] || '';
  return {
    id, path,
    active: Boolean(id) && !inactivePattern.test(status),
    unnamed: decisionIndexPattern.test(path) && fields.status.length > (id ? 1 : 0),
    text: body.join(' ').replace(/\s+/g, ' ').trim(),
    guards: fields.guard,
    approvals: fields['owner approval'],
  };
}

function gitText(root, args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 2 ** 26, stdio: ['ignore', 'pipe', 'ignore'] });
}

function checkMarkdownLinks({ root, markdownFiles, targetSets, warnings }) {
  for (const file of markdownFiles) {
    const text = readText(root, file);
    const links = extractMarkdownLinks(text);
    for (const link of links) {
      if (link.missingReference) {
        warnings.push({
          code: 'broken-link',
          path: file,
          line: link.line,
          message: `reference-style link has no definition: [${link.label}]`,
          action: 'Add a matching reference definition or convert the route to an inline link.',
        });
        continue;
      }
      const resolved = resolveInternalLinkTarget({ root, fromFile: file, href: link.href });
      if (!resolved) continue;
      if (!targetSets.files.has(resolved) && !targetSets.directories.has(resolved)) {
        warnings.push({
          code: 'broken-link',
          path: file,
          line: link.line,
          message: `internal link target does not exist: ${link.href}`,
          action: `Fix the link or add the routed file: ${resolved}`,
        });
      }
    }
  }
}

function buildRepositoryTargetSets(files) {
  const directories = new Set();
  for (const file of files) {
    const parts = file.split('/');
    parts.pop();
    for (let index = 1; index <= parts.length; index += 1) {
      directories.add(parts.slice(0, index).join('/'));
    }
  }
  return {
    files: new Set(files),
    directories,
  };
}

function checkDurableMetadata({ root, markdownFiles, warnings, asOf }) {
  for (const file of markdownFiles) {
    const text = readText(root, file);
    const metadata = mergeMetadata(parseFrontmatter(text), parseBodyMetadata(text));
    const metadataRequired = requiresDurableMetadata(file);

    if (metadataRequired && !metadata) {
      warnings.push({
        code: 'missing-metadata',
        path: file,
        message: 'load-bearing durable artifact is missing lifecycle metadata.',
        action: `Add frontmatter fields: ${[...requiredMetadataFields, ...optionalMetadataFields].join(', ')}.`,
      });
      continue;
    }

    if (!metadata) continue;

    const normalized = normalizeMetadata(metadata.fields);
    if (!metadataRequired) continue;

    for (const field of requiredMetadataFields) {
      if (!hasValue(normalized[field])) {
        warnings.push({
          code: 'missing-metadata-field',
          path: file,
          line: metadata.lineByField[field] ?? 1,
          message: `load-bearing durable artifact is missing "${field}" metadata.`,
          action: 'Add the field or move the artifact out of a load-bearing contract/decision directory.',
        });
      }
    }

    if (hasValue(normalized.status) && !statusValues.has(String(normalized.status).toLowerCase())) {
      warnings.push({
        code: 'unknown-status',
        path: file,
        line: metadata.lineByField.status ?? 1,
        message: `metadata status "${normalized.status}" is not one of: ${[...statusValues].join(', ')}.`,
        action: 'Use a known lifecycle status or update the local doctor policy deliberately.',
      });
    }

    if (hasValue(normalized.last_reviewed) && !parseDateOnly(normalized.last_reviewed)) {
      warnings.push({
        code: 'invalid-last-reviewed',
        path: file,
        line: metadata.lineByField.last_reviewed ?? 1,
        message: `last_reviewed is not YYYY-MM-DD: ${normalized.last_reviewed}`,
        action: 'Use a date-only value so freshness metadata can be audited deterministically.',
      });
    }

    if (hasValue(normalized.review_after)) {
      const reviewAfter = parseDateOnly(normalized.review_after);
      if (!reviewAfter) {
        if (metadata.fieldKind?.review_after !== 'body') {
          warnings.push({
            code: 'invalid-review-after',
            path: file,
            line: metadata.lineByField.review_after ?? 1,
            message: `review_after is not YYYY-MM-DD: ${normalized.review_after}`,
            action: 'Use a date-only value so stale durable memory can be audited deterministically.',
          });
        }
      } else if (reviewAfter < asOf) {
        warnings.push({
          code: 'stale-metadata',
          path: file,
          line: metadata.lineByField.review_after ?? 1,
          message: `review_after ${formatDate(reviewAfter)} is before audit date ${formatDate(asOf)}.`,
          action: 'Re-review the source of truth, update the date, or retire/supersede the artifact.',
        });
      }
    }

    if (String(normalized.status).toLowerCase() === 'superseded' && !hasValue(normalized.superseded_by)) {
      warnings.push({
        code: 'missing-superseded-by',
        path: file,
        line: metadata.lineByField.status ?? 1,
        message: 'superseded artifact does not name superseded_by.',
        action: 'Point to the replacement artifact or explain why none exists.',
      });
    }
  }
}

function checkAlwaysOnLeakage({ root, files, warnings }) {
  const lineLeakagePatterns = [
    /^##\s+(Data Contracts?|Repo Contracts?|Evidence Packs?|Agent Runtime Safety)\b/i,
    /^###\s+Compact Example\b/i,
    /\bTrigger conditions:\s*/i,
    /\bTrigger evidence:\s*/i,
    /\bSmaller control:\s*/i,
  ];
  const windowLeakagePattern = /\bSource of truth:\s*[\s\S]{0,160}\bLast reviewed:\s*/i;

  for (const file of files) {
    const text = readText(root, file);
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      const window = lines.slice(index, index + 6).join('\n');
      const leaks = lineLeakagePatterns.some((pattern) => pattern.test(line))
        || (/\bSource of truth:\s*/i.test(line) && windowLeakagePattern.test(window));
      if (!leaks) continue;
      warnings.push({
        code: 'always-on-leakage',
        path: file,
        line: index + 1,
        message: 'always-on instructions appear to include optional-module detail instead of a route.',
        action: 'Move details into routed docs or a skill; keep always-on files as short entry points.',
      });
      break;
    }
  }
}

function checkDuplicateAlwaysOnGuidance({ root, files, warnings }) {
  const occurrences = new Map();
  for (const file of files) {
    const text = readText(root, file);
    const lines = text.replace(/\r\n/g, '\n').split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index].trim().replace(/\s+/g, ' ');
      if (line.length < 80) continue;
      if (/^```/.test(line)) continue;
      if (!occurrences.has(line)) occurrences.set(line, []);
      occurrences.get(line).push({ file, line: index + 1 });
    }
  }

  for (const [line, hits] of occurrences.entries()) {
    const uniqueFiles = new Set(hits.map((hit) => hit.file));
    if (uniqueFiles.size < 2) continue;
    const first = hits[0];
    warnings.push({
      code: 'duplicate-guidance',
      path: first.file,
      line: first.line,
      message: `long guidance line is duplicated across always-on files: "${line.slice(0, 96)}${line.length > 96 ? '...' : ''}"`,
      action: 'Keep the full guidance in AGENTS.md or routed docs and make adapters point back to it.',
    });
  }
}

function listAlwaysOnAuditFiles(files) {
  return files.filter(isAlwaysOnAuditFile).sort();
}

function isAlwaysOnAuditFile(file) {
  if (file.startsWith('test/fixtures/') || file.includes('/test/fixtures/')) return false;
  const parts = file.split('/');
  const name = parts.at(-1);
  if (alwaysOnFileNames.has(name)) return true;
  if (file === '.github/copilot-instructions.md' || file.endsWith('/.github/copilot-instructions.md')) return true;
  if (file.startsWith('.cursor/rules/') || file.includes('/.cursor/rules/')) return true;
  if (file.startsWith('.windsurf/rules/') || file.includes('/.windsurf/rules/')) return true;
  return false;
}

function listRepositoryFiles(root) {
  const gitFiles = listGitFiles(root);
  if (gitFiles) return gitFiles;
  return walkFiles(root).map((file) => slash(relative(root, file))).sort();
}

function listGitFiles(root) {
  try {
    const tracked = execFileSync('git', ['-C', root, 'ls-files', '-z', '--cached'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const untracked = execFileSync('git', ['-C', root, 'ls-files', '-z', '--others', '--exclude-standard'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const files = [
      ...tracked.split('\0').filter(Boolean).map(slash).filter((file) => existsSync(resolve(root, file))),
      ...untracked.split('\0').filter(Boolean).map(slash).filter(shouldAuditUntrackedFile),
    ].sort();
    return files;
  } catch {
    return null;
  }
}

function shouldAuditUntrackedFile(file) {
  const normalized = slash(file);
  return normalized.startsWith('docs/')
    || normalized.startsWith('templates/')
    || normalized.startsWith('.agents/')
    || isAlwaysOnAuditFile(normalized)
    || ['README.md', 'CHANGELOG.md', 'REFERENCES.md'].includes(normalized);
}

function walkFiles(root, prefix = '') {
  const dir = prefix ? join(root, prefix) : root;
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (ignoredDirectories.has(entry.name)) return [];
    const child = join(dir, entry.name);
    if (entry.isDirectory()) return walkFiles(root, join(prefix, entry.name));
    if (entry.isFile()) return [child];
    return [];
  });
}

function requiresDurableMetadata(file) {
  const normalized = slash(file);
  if (normalized.endsWith('/INDEX.md')) return false;
  if (/^docs\/data-contracts\/.+\.md$/i.test(normalized)) return true;
  if (/^docs\/repo-contracts\/.+\.md$/i.test(normalized)) return true;
  if (/^docs\/adr\/.+\.md$/i.test(normalized)) return true;
  if (/^docs\/adrs\/.+\.md$/i.test(normalized)) return true;
  return false;
}

function extractMarkdownLinks(text) {
  const links = [];
  const referenceDefinitions = new Map();
  const linkLines = [];
  for (const { line, offset, lineNumber } of visibleMarkdownLines(text)) {
    const linkLine = maskInlineCodeSpans(line);
    const definition = parseReferenceDefinition(linkLine, offset, lineNumber);
    if (definition) referenceDefinitions.set(normalizeReferenceLabel(definition.label), definition);
    linkLines.push({ line: linkLine, offset, lineNumber, isReferenceDefinition: Boolean(definition) });
  }

  for (const item of linkLines) {
    if (item.isReferenceDefinition) continue;
    links.push(...extractInlineLinks(item.line, item.offset, item.lineNumber));
    links.push(...extractReferenceUsageLinks(item.line, item.offset, item.lineNumber, referenceDefinitions));
  }
  return links;
}

function* visibleMarkdownLines(text) {
  const normalized = text.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  let activeFence = null;
  const htmlCommentState = { inComment: false };
  let listContexts = [];
  let offset = 0;

  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const line = lines[lineIndex];
    const lineOffset = offset;
    offset += line.length + 1;
    const uncommentedLine = activeFence ? line : maskHtmlComments(line, htmlCommentState);
    listContexts = updateListContexts(uncommentedLine, listContexts);
    const containerLine = markdownContainerLine(uncommentedLine, listContexts);
    const fence = parseMarkdownFence(containerLine);
    if (activeFence) {
      if (closesMarkdownFence(fence, activeFence)) activeFence = null;
      continue;
    }
    if (fence) {
      activeFence = fence;
      continue;
    }
    if (isIndentedCodeLine(uncommentedLine, { listContexts })) continue;
    yield { line: uncommentedLine, offset: lineOffset, lineNumber: lineIndex + 1, inContainer: containerLine !== uncommentedLine };
  }
}

function maskInlineCodeSpans(line) {
  let masked = '';
  let codeFence = '';
  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '`') {
      let end = index + 1;
      while (end < line.length && line[end] === '`') end += 1;
      const run = line.slice(index, end);
      if (!codeFence) {
        codeFence = run;
      } else if (run === codeFence) {
        codeFence = '';
      }
      masked += ' '.repeat(run.length);
      index = end - 1;
      continue;
    }
    masked += codeFence ? ' ' : line[index];
  }
  return masked;
}

function maskHtmlComments(line, state) {
  let masked = '';
  let index = 0;
  while (index < line.length) {
    if (state.inComment) {
      const end = line.indexOf('-->', index);
      if (end < 0) {
        masked += ' '.repeat(line.length - index);
        return masked;
      }
      masked += ' '.repeat(end + 3 - index);
      index = end + 3;
      state.inComment = false;
      continue;
    }

    const start = line.indexOf('<!--', index);
    if (start < 0) {
      masked += line.slice(index);
      return masked;
    }
    masked += line.slice(index, start);
    const end = line.indexOf('-->', start + 4);
    if (end < 0) {
      masked += ' '.repeat(line.length - start);
      state.inComment = true;
      return masked;
    }
    masked += ' '.repeat(end + 3 - start);
    index = end + 3;
  }
  return masked;
}

function parseMarkdownFence(line) {
  const match = /^( {0,3})(`{3,}|~{3,})/.exec(line);
  if (!match) return null;
  return {
    marker: match[2][0],
    length: match[2].length,
    canClose: !line.slice(match[0].length).trim(),
  };
}

function closesMarkdownFence(fence, activeFence) {
  return Boolean(fence?.canClose && fence.marker === activeFence.marker && fence.length >= activeFence.length);
}

function markdownContainerLine(line, listContexts = []) {
  const unquotedLine = stripMarkdownBlockquote(line);
  const listItem = parseMarkdownListItem(unquotedLine);
  if (listItem) return unquotedLine.slice(listItem.contentStart);
  const indent = indentationWidth(unquotedLine.match(/^[ \t]*/)?.[0] ?? '');
  const parent = deepestListParent(indent, listContexts);
  if (!parent || indent < parent.contentIndent) return unquotedLine;
  return removeIndentWidth(unquotedLine, parent.contentIndent);
}

function stripMarkdownBlockquote(line) {
  let value = line;
  let previous = null;
  while (value !== previous) {
    previous = value;
    value = value.replace(/^( {0,3})>\s?/, '$1');
  }
  return value;
}

function removeIndentWidth(line, targetWidth) {
  let width = 0;
  let index = 0;
  while (index < line.length && width < targetWidth) {
    const character = line[index];
    if (character === ' ') {
      width += 1;
    } else if (character === '\t') {
      width += 4;
    } else {
      break;
    }
    index += 1;
  }
  return line.slice(index);
}

function isIndentedCodeLine(line, context = {}) {
  if (!/^( {4}|\t)/.test(line)) return false;
  const indent = indentationWidth(line.match(/^[ \t]*/)?.[0] ?? '');
  const parent = deepestListParent(indent, context.listContexts ?? []);
  if (parent && indent < parent.contentIndent + 4) return false;
  return true;
}

function updateListContexts(line, current) {
  const listItem = parseMarkdownListItem(line);
  if (!listItem) {
    if (!line.trim()) return current;
    const indent = indentationWidth(line.match(/^[ \t]*/)?.[0] ?? '');
    const parent = deepestListParent(indent, current);
    if (parent && indent < parent.contentIndent + 4) return current;
    return [];
  }
  return [
    ...current.filter((item) => item.indent < listItem.indent),
    listItem,
  ];
}

function parseMarkdownListItem(line) {
  const match = /^([ \t]*)([-+*]|\d+[.)])([ \t]+)/.exec(line);
  if (!match) return null;
  const indent = indentationWidth(match[1]);
  return {
    indent,
    contentIndent: indent + match[2].length + indentationWidth(match[3]),
    contentStart: match[0].length,
  };
}

function deepestListParent(indent, contexts) {
  return contexts
    .filter((item) => item.indent < indent)
    .sort((left, right) => right.indent - left.indent)[0];
}

function indentationWidth(value) {
  let width = 0;
  for (const character of value) {
    width += character === '\t' ? 4 : 1;
  }
  return width;
}

function parseReferenceDefinition(line, lineOffset, lineNumber) {
  const match = /^\s{0,3}\[([^\]\n]+)]:\s*(.*)$/.exec(line);
  if (!match) return null;
  if (match[1].startsWith('^')) return null;
  const destination = parseLinkDestination(match[2]);
  if (!destination) return null;
  const column = line.indexOf(destination.href, line.indexOf(']:') + 2);
  return {
    label: match[1],
    href: destination.href,
    index: lineOffset + Math.max(column, 0),
    line: lineNumber,
  };
}

function extractReferenceUsageLinks(line, lineOffset, lineNumber, referenceDefinitions) {
  const links = [];
  const pattern = /(!?)\[([^\]\n]+)\]\[([^\]\n]*)\]/g;
  const consumedRanges = [];
  let match;
  while ((match = pattern.exec(line))) {
    if (match[1]) continue;
    consumedRanges.push([match.index, pattern.lastIndex]);
    const label = normalizeReferenceLabel(match[3] || match[2]);
    const definition = referenceDefinitions.get(label);
    if (!definition) {
      links.push({
        href: '',
        missingReference: true,
        label: match[3] || match[2],
        index: lineOffset + match.index,
        line: lineNumber,
      });
      continue;
    }
    links.push({ href: definition.href, index: lineOffset + match.index, line: lineNumber });
  }

  const shortcutPattern = /(!?)\[([^\]\n]+)\]/g;
  while ((match = shortcutPattern.exec(line))) {
    if (match[1]) continue;
    if (consumedRanges.some(([start, end]) => match.index >= start && match.index < end)) continue;
    const next = line[shortcutPattern.lastIndex];
    if (next === '(' || next === '[' || next === ':') continue;
    const definition = referenceDefinitions.get(normalizeReferenceLabel(match[2]));
    if (!definition) continue;
    links.push({ href: definition.href, index: lineOffset + match.index, line: lineNumber });
  }
  return links;
}

function normalizeReferenceLabel(label) {
  return label.trim().replace(/\s+/g, ' ').toLowerCase();
}

function extractInlineLinks(line, lineOffset, lineNumber) {
  const links = [];
  const openLabels = [];

  for (let index = 0; index < line.length; index += 1) {
    if (line[index] === '\\') {
      index += 1;
    } else if (line.startsWith('![', index)) {
      openLabels.push({ isImage: true });
      index += 1;
    } else if (line[index] === '[') {
      openLabels.push({ isImage: false });
    } else if (line[index] === ']') {
      const label = openLabels.pop();
      if (!label || line[index + 1] !== '(') continue;
      const parsed = parseInlineLinkDestination(line, index + 2);
      if (!parsed) continue;
      links.push({ href: parsed.href.trim(), index: lineOffset + index + 2, line: lineNumber, isImage: label.isImage });
      index = parsed.end;
    }
  }

  return links;
}

function parseLinkDestination(rest) {
  const text = rest.trimStart();
  if (!text) return null;
  if (text.startsWith('<')) {
    const end = text.indexOf('>');
    if (end < 0) return null;
    return { href: text.slice(0, end + 1) };
  }
  const match = /^\S+/.exec(text);
  return match ? { href: match[0] } : null;
}

function parseInlineLinkDestination(line, start) {
  if (line[start] === '<') {
    const closeAngle = line.indexOf('>', start + 1);
    if (closeAngle < 0) return null;
    const closeParen = line.indexOf(')', closeAngle + 1);
    if (closeParen < 0) return null;
    return { href: line.slice(start, closeAngle + 1), end: closeParen };
  }

  let depth = 0;
  let href = '';
  for (let index = start; index < line.length; index += 1) {
    const char = line[index];
    if (char === '\\' && index + 1 < line.length) {
      href += char + line[index + 1];
      index += 1;
      continue;
    }
    if (char === '(') {
      depth += 1;
      href += char;
      continue;
    }
    if (char === ')') {
      if (depth === 0) return { href, end: index };
      depth -= 1;
      href += char;
      continue;
    }
    href += char;
  }

  return null;
}

function resolveInternalLinkTarget({ root, fromFile, href }) {
  const target = normalizeInternalLinkTarget(href);
  if (!target) return null;
  const absolute = target.rootRelative
    ? resolve(root, target.path.replace(/^\/+/, ''))
    : resolve(root, dirname(fromFile), target.path);
  const resolved = slash(relative(root, absolute));
  if (!resolved || resolved === '..' || resolved.startsWith('../')) return null;
  return resolved;
}

function normalizeInternalLinkTarget(rawHref) {
  let href = rawHref.trim();
  if (!href || href.startsWith('#')) return null;
  if (href.startsWith('<') && href.endsWith('>')) href = href.slice(1, -1);
  if (href.startsWith('//')) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return null;
  href = stripMarkdownLinkTitle(href);
  const withoutAnchor = href.split('#')[0].split('?')[0];
  if (!withoutAnchor) return null;
  try {
    return { path: decodeURIComponent(withoutAnchor), rootRelative: withoutAnchor.startsWith('/') };
  } catch {
    return { path: withoutAnchor, rootRelative: withoutAnchor.startsWith('/') };
  }
}

function stripMarkdownLinkTitle(href) {
  const quotedTitle = /\s+(?=["'])/.exec(href);
  if (quotedTitle) return href.slice(0, quotedTitle.index);
  const parenthesizedTitle = /\s+\([^)]*\)$/.exec(href);
  if (parenthesizedTitle) return href.slice(0, parenthesizedTitle.index);
  return href;
}

function parseFrontmatter(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines[0] !== '---') return null;
  const end = lines.findIndex((line, index) => index > 0 && line === '---');
  if (end < 0) return null;
  const fields = {};
  const lineByField = {};
  for (let index = 1; index < end; index += 1) {
    const match = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(lines[index]);
    if (!match) continue;
    const key = normalizeFieldName(match[1]);
    fields[key] = unquote(match[2].trim());
    lineByField[key] = index + 1;
  }
  const fieldKind = Object.fromEntries(Object.keys(fields).map((key) => [key, 'frontmatter']));
  return { fields, lineByField, fieldKind, kind: 'frontmatter' };
}

function parseBodyMetadata(text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const fields = {};
  const lineByField = {};
  const fieldKind = {};
  let validationLine = null;
  let activeFence = null;
  let inHeaderMetadata = true;
  const htmlCommentState = { inComment: false };
  let listContexts = [];

  for (let index = 0; index < lines.length; index += 1) {
    const uncommentedLine = activeFence ? lines[index] : maskHtmlComments(lines[index], htmlCommentState);
    const line = uncommentedLine.trim();
    const lineListContexts = updateListContexts(uncommentedLine, listContexts);
    const fence = parseMarkdownFence(markdownContainerLine(uncommentedLine, lineListContexts));
    if (activeFence) {
      if (closesMarkdownFence(fence, activeFence)) activeFence = null;
      listContexts = lineListContexts;
      continue;
    }
    if (fence) {
      activeFence = fence;
      listContexts = lineListContexts;
      continue;
    }
    if (isIndentedCodeLine(uncommentedLine, { listContexts: lineListContexts })) {
      listContexts = lineListContexts;
      continue;
    }
    listContexts = lineListContexts;
    if (/^##\s+Validation\b/i.test(line)) validationLine = index + 1;
    if (/^##\s+/.test(line)) inHeaderMetadata = false;
    if (!inHeaderMetadata) continue;
    const match = /^([A-Za-z][A-Za-z -]*):\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = normalizeFieldName(match[1]);
    if (!bodyMetadataFields.has(key)) continue;
    fields[key] = unquote(match[2].trim());
    lineByField[key] = index + 1;
    fieldKind[key] = 'body';
  }

  if (!Object.keys(fields).length) return null;
  if (!hasValue(fields.provenance) && validationLine) {
    fields.provenance = 'validation section';
    lineByField.provenance = validationLine;
    fieldKind.provenance = 'body';
  }
  return { fields, lineByField, fieldKind, kind: 'body' };
}

function mergeMetadata(frontmatter, body) {
  if (!frontmatter) return body;
  if (!body) return frontmatter;
  return {
    fields: { ...body.fields, ...frontmatter.fields },
    lineByField: { ...body.lineByField, ...frontmatter.lineByField },
    fieldKind: { ...body.fieldKind, ...frontmatter.fieldKind },
    kind: 'mixed',
  };
}

function normalizeMetadata(fields) {
  return Object.fromEntries(
    Object.entries(fields).map(([key, value]) => [normalizeFieldName(key), value]),
  );
}

function normalizeFieldName(name) {
  return name.replace(/[\s-]+/g, '_').toLowerCase();
}

function hasValue(value) {
  return value !== undefined && value !== null && String(value).trim() !== '' && String(value).trim().toLowerCase() !== 'none';
}

function unquote(value) {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }
  return value;
}

function parseDateOnly(value) {
  if (value instanceof Date) return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date;
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function readText(root, file) {
  return readFileSync(resolve(root, file), 'utf8');
}

function sortFindings(findings) {
  return [...findings].sort((left, right) => (
    left.path.localeCompare(right.path)
    || (left.line ?? 0) - (right.line ?? 0)
    || left.code.localeCompare(right.code)
  ));
}

function slash(path) {
  return path.split(sep).join('/');
}

if (process.argv[1] && resolve(process.argv[1]) === currentScript) {
  main();
}
