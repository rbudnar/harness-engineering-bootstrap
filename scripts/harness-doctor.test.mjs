import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { renderTextReport, requiredCheckNames, runDecisionGate, runDoctor } from './harness-doctor.mjs';

const testDir = dirname(fileURLToPath(import.meta.url));
const doctorScript = resolve(testDir, 'harness-doctor.mjs');
const decisionFixtures = resolve(testDir, '../test/fixtures/harness-doctor/decision-memory');

test('passes a routed contract with complete lifecycle metadata', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n\nRead routed docs when a task triggers them.\n',
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog orders table
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
supersedes: none
superseded_by: none
---

# Orders Data Contract
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
    assert.equal(renderTextReport(report).includes('OK: no actionable warnings.'), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('accepts contract-memory body metadata shape for routed contracts', () => {
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': `# Orders Data Contract

Status: active
Owner: Data Platform
Source of truth: warehouse catalog orders table
Last reviewed: 2026-06-01
Review after: 2026-12-01

## Validation

- Inspect: warehouse catalog orders table
- Test/check: contract fixture replay

# Known Pitfalls
`,
    'docs/repo-contracts/INDEX.md': '# Repo Contracts\n\n- [Design Tokens](design-tokens.md)\n',
    'docs/repo-contracts/design-tokens.md': `# Design Token Repo Contract

Status: active
Owner: Frontend Platform
Source of truth: design-system generated tokens package
Last reviewed: 2026-06-01
Review after: 2026-12-01

## Validation

- Inspect: design-system release notes
- Test/check: token import snapshot
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores fenced examples when parsing body metadata', () => {
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': `# Orders Data Contract

\`\`\`markdown
Status: active
Owner: Data Platform
Source of truth: warehouse catalog orders table
Last reviewed: 2026-06-01
Review after: 2026-12-01
Provenance: example
\`\`\`
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'missing-metadata'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores nested fenced examples when parsing body metadata', () => {
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': [
      '# Orders Data Contract',
      '',
      '````markdown',
      '```yaml',
      'Status: active',
      'Owner: Data Platform',
      'Source of truth: warehouse catalog orders table',
      'Last reviewed: 2026-06-01',
      'Review after: 2026-12-01',
      'Provenance: example',
      '```',
      '````',
      '',
    ].join('\n'),
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'missing-metadata'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores list-item fenced examples when parsing body metadata', () => {
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': [
      '# Orders Data Contract',
      '',
      '- ```yaml',
      '  Status: active',
      '  Owner: Data Platform',
      '  Source of truth: warehouse catalog orders table',
      '  Last reviewed: 2026-06-01',
      '  Review after: 2026-12-01',
      '  Provenance: example',
      '  ```',
      '',
    ].join('\n'),
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'missing-metadata'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores HTML-commented examples when parsing body metadata', () => {
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': `# Orders Data Contract

<!--
Status: active
Owner: Data Platform
Source of truth: warehouse catalog orders table
Last reviewed: 2026-06-01
Review after: 2026-12-01
Provenance: example
-->
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'missing-metadata'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores indented examples when parsing body metadata', () => {
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': `# Orders Data Contract

    Status: active
    Owner: Data Platform
    Source of truth: warehouse catalog orders table
    Last reviewed: 2026-06-01
    Review after: 2026-12-01
    Provenance: example
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'missing-metadata'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('accepts non-date review-after triggers in contract body metadata', () => {
  const root = makeRepo({
    'docs/repo-contracts/INDEX.md': '# Repo Contracts\n\n- [Design Tokens](design-tokens.md)\n',
    'docs/repo-contracts/design-tokens.md': `# Design Token Repo Contract

Status: active
Owner: Frontend Platform
Source of truth: design-system generated tokens package
Last reviewed: 2026-06-01
Review after: next design-system major version

## Validation

- Inspect: design-system release notes
- Test/check: token import snapshot
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('checks supersession metadata after body review triggers', () => {
  const root = makeRepo({
    'docs/repo-contracts/INDEX.md': '# Repo Contracts\n\n- [Design Tokens](design-tokens.md)\n',
    'docs/repo-contracts/design-tokens.md': `# Design Token Repo Contract

Status: superseded
Owner: Frontend Platform
Source of truth: design-system generated tokens package
Last reviewed: 2026-06-01
Review after: next design-system major version

## Validation

- Inspect: design-system release notes
- Test/check: token import snapshot
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'missing-superseded-by'
      && warning.path === 'docs/repo-contracts/design-tokens.md'
    )));
    assert(!report.warnings.some((warning) => warning.code === 'invalid-review-after'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('merges unrelated frontmatter with contract body metadata', () => {
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': `---
title: Orders
---

# Orders Data Contract

Status: active
Owner: Data Platform
Source of truth: warehouse catalog orders table
Last reviewed: 2026-06-01
Review after: 2026-12-01

## Validation

- Inspect: warehouse catalog orders table
- Test/check: contract fixture replay
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('warns for stale metadata, missing metadata, missing indexes, and broken links', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [missing docs](/docs/missing.md).\n',
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n- [Missing](missing.md)\n',
    'docs/data-contracts/orders.md': '# Orders Data Contract\n',
    'docs/repo-contracts/upstream.md': `---
status: active
owner: Platform
source_of_truth: upstream repo
last_reviewed: 2026-01-01
review_after: 2026-02-01
provenance: manual audit
---

# Upstream Repo Contract
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const codes = report.warnings.map((warning) => warning.code);
    assert(codes.includes('broken-link'));
    assert(report.warnings.some((warning) => warning.message.includes('/docs/missing.md')));
    assert(codes.includes('missing-metadata'));
    assert(codes.includes('missing-repo-contract-index'));
    assert(codes.includes('stale-metadata'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('warns when load-bearing last_reviewed metadata is malformed', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog orders table
last_reviewed: yesterday
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

# Orders Data Contract
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => warning.code === 'invalid-last-reviewed'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores angle-bracket external links', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [external docs](<https://example.com/docs?ref=heb>).\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores protocol-relative external links', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [cdn](//cdn.example.com/lib.js).\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores internal links that normalize outside the repo root', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [escaped](/docs/../../outside.md).\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('reports case-only broken Markdown links on case-insensitive filesystems', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [Foo](docs/Foo.md).\n',
    'docs/foo.md': '# Foo\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'broken-link'
      && warning.path === 'README.md'
      && warning.message.includes('docs/Foo.md')
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('accepts inline links with parenthesized titles', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [Guide](docs/guide.md (Guide)).\n',
    'docs/guide.md': '# Guide\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores markdown links inside inline code spans', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nUse `[missing](docs/missing.md)` syntax, then see [ok](docs/ok.md).\n',
    'docs/ok.md': '# OK\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores markdown links inside nested fenced examples', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': [
      '# Project',
      '',
      '````markdown',
      '```text',
      '[Missing](docs/missing.md)',
      '```',
      '````',
      '',
    ].join('\n'),
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(!report.warnings.some((warning) => warning.code === 'broken-link'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores markdown links inside list-contained fenced examples', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': [
      '# Project',
      '',
      '- Example:',
      '    ```markdown',
      '    [Missing](docs/missing.md)',
      '    ```',
      '',
    ].join('\n'),
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(!report.warnings.some((warning) => warning.code === 'broken-link'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores markdown links inside blockquoted fenced examples', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': [
      '# Project',
      '',
      '> ```markdown',
      '> [Missing](docs/missing.md)',
      '> ```',
      '',
    ].join('\n'),
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(!report.warnings.some((warning) => warning.code === 'broken-link'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('accepts exact-case directory links but warns for case-only directory drift', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [docs](docs/) and [wrong case](Docs/).\n',
    'docs/guide.md': '# Guide\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const brokenLinks = report.warnings.filter((warning) => warning.code === 'broken-link');
    assert.equal(brokenLinks.length, 1);
    assert.equal(brokenLinks[0].message.includes('Docs/'), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('reports always-on leakage on the matched marker line', () => {
  const root = makeRepo({
    'AGENTS.md': [
      '# Agent Instructions',
      '',
      'Keep this file short and route details elsewhere.',
      '',
      'Trigger conditions: when external data changes.',
    ].join('\n'),
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const warning = report.warnings.find((item) => item.code === 'always-on-leakage');
    assert.equal(warning?.line, 5);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('reports plural optional-module headings in always-on files', () => {
  const root = makeRepo({
    'AGENTS.md': [
      '# Agent Instructions',
      '',
      'Keep this file short and route details elsewhere.',
      '',
      '## Data Contracts',
      '',
      'Optional-module detail belongs in routed docs.',
    ].join('\n'),
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const warning = report.warnings.find((item) => item.code === 'always-on-leakage');
    assert.equal(warning?.line, 5);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('reports optional-module admission labels in always-on files', () => {
  const root = makeRepo({
    'AGENTS.md': [
      '# Agent Instructions',
      '',
      'Keep this file short and route details elsewhere.',
      '',
      'Trigger evidence: copied optional module criteria.',
      'Smaller control: a route would be enough.',
      'Validation: run a routed validator.',
      'Retirement: delete when no longer useful.',
    ].join('\n'),
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const warning = report.warnings.find((item) => item.code === 'always-on-leakage');
    assert.equal(warning?.line, 5);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores non-load-bearing frontmatter metadata', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': `---
status: published
review_after: soon
---

# Project
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('warns when always-on files carry colon-marker optional detail or duplicate long guidance', () => {
  const duplicate = 'This exact long guidance belongs in one canonical file, not repeated across multiple always-on adapters.';
  const root = makeRepo({
    'AGENTS.md': `# Agent Instructions

Trigger conditions: when external data changes.
Source of truth: copied docs
Last reviewed: 2026-06-01

${duplicate}
`,
    'CLAUDE.md': `# Claude

${duplicate}
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const codes = report.warnings.map((warning) => warning.code);
    assert(codes.includes('always-on-leakage'));
    assert(codes.includes('duplicate-guidance'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('audits directory-backed always-on adapters', () => {
  const duplicate = 'This directory backed adapter guidance is too long to duplicate across multiple always-on rule files.';
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    '.cursor/rules/repo.mdc': `# Cursor Rules

Trigger conditions: copied optional detail.

${duplicate}
`,
    '.windsurf/rules/repo.md': `# Windsurf Rules

${duplicate}
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const codes = report.warnings.map((warning) => warning.code);
    assert.equal(report.summary.checkedAlwaysOnFiles, 3);
    assert(codes.includes('always-on-leakage'));
    assert(codes.includes('duplicate-guidance'));
    assert(report.warnings.some((warning) => warning.path === '.cursor/rules/repo.mdc'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('checks links in directory-backed always-on adapters', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    '.cursor/rules/repo.mdc': '# Cursor Rules\n\nSee [missing](../../docs/missing.md).\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'broken-link'
      && warning.path === '.cursor/rules/repo.mdc'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('audits nested AGENTS.md files without treating fixtures as live instructions', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'packages/app/AGENTS.md': `# Package Instructions

Trigger conditions: copied optional detail.
`,
    'test/fixtures/example/AGENTS.md': `# Fixture Instructions

Trigger conditions: fixture detail.
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.checkedAlwaysOnFiles, 2);
    assert(report.warnings.some((warning) => (
      warning.code === 'always-on-leakage'
      && warning.path === 'packages/app/AGENTS.md'
    )));
    assert(!report.warnings.some((warning) => warning.path === 'test/fixtures/example/AGENTS.md'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('warns when plural ADR files are missing an index route', () => {
  const root = makeRepo({
    'docs/adrs/ADR-001.md': `---
status: active
owner: Platform
source_of_truth: architecture review
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner review
---

# ADR 001
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => warning.code === 'missing-adrs-index'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('treats uppercase Markdown extensions as routed artifacts', () => {
  const root = makeRepo({
    'docs/data-contracts/orders.MD': `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

# Orders
`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'missing-data-contract-index'
      && warning.path === 'docs/data-contracts'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('requires exact route-index link targets for load-bearing artifacts', () => {
  const metadata = `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

`;
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Backorders](backorders.md)\n',
    'docs/data-contracts/backorders.md': `${metadata}# Backorders\n`,
    'docs/data-contracts/orders.md': `${metadata}# Orders\n`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'unindexed-artifact'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('does not count hidden reference definitions as route-index entries', () => {
  const metadata = `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

`;
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n[orders]: orders.md\n',
    'docs/data-contracts/orders.md': `${metadata}# Orders\n`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'unindexed-artifact'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('does not count HTML-commented links as route-index entries', () => {
  const metadata = `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

`;
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n<!-- [Orders](orders.md) -->\n',
    'docs/data-contracts/orders.md': `${metadata}# Orders\n`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'unindexed-artifact'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('does not count indented code links as route-index entries', () => {
  const metadata = `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

`;
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n    - [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': `${metadata}# Orders\n`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'unindexed-artifact'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('does not count list-contained fenced code links as route-index entries', () => {
  const metadata = `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

`;
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': [
      '# Data Contracts',
      '',
      '- Example:',
      '    ```markdown',
      '    - [Orders](orders.md)',
      '    ```',
      '',
    ].join('\n'),
    'docs/data-contracts/orders.md': `${metadata}# Orders\n`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'unindexed-artifact'
      && warning.path === 'docs/data-contracts/orders.md'
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('counts visible nested-list routes in indexes', () => {
  const metadata = `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

`;
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- Current\n    - [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': `${metadata}# Orders\n`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(!report.warnings.some((warning) => warning.code === 'unindexed-artifact'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('counts visible reference-style routes in indexes', () => {
  const metadata = `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

`;
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders][orders]\n\n[orders]: orders.md\n',
    'docs/data-contracts/orders.md': `${metadata}# Orders\n`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(!report.warnings.some((warning) => warning.code === 'unindexed-artifact'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('counts visible shortcut reference routes in indexes', () => {
  const metadata = `---
status: active
owner: Data Platform
source_of_truth: warehouse catalog
last_reviewed: 2026-06-01
review_after: 2026-12-01
provenance: owner-reviewed fixture
---

`;
  const root = makeRepo({
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders]\n\n[Orders]: orders.md\n',
    'docs/data-contracts/orders.md': `${metadata}# Orders\n`,
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(!report.warnings.some((warning) => warning.code === 'unindexed-artifact'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('warns when visible reference-style links have no definition', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [Guide][guide].\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'broken-link'
      && warning.path === 'README.md'
      && warning.message.includes('[guide]')
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('checks shortcut reference link targets', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [Guide].\n\n[Guide]: docs/missing.md\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'broken-link'
      && warning.path === 'README.md'
      && warning.message.includes('docs/missing.md')
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('checks visible nested-list link targets', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\n- Docs\n    - [Guide](docs/missing.md)\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'broken-link'
      && warning.path === 'README.md'
      && warning.line === 4
      && warning.message.includes('docs/missing.md')
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('checks visible list-continuation link targets', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\n- Routes:\n    [Guide](docs/missing.md)\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => (
      warning.code === 'broken-link'
      && warning.path === 'README.md'
      && warning.line === 4
      && warning.message.includes('docs/missing.md')
    )));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores links in list-contained indented code blocks', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\n- Routes:\n      [Guide](docs/missing.md)\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(!report.warnings.some((warning) => warning.code === 'broken-link'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('includes untracked non-ignored harness files in git repositories', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
  });

  try {
    execFileSync('git', ['-C', root, 'init', '-q']);
    execFileSync('git', ['-C', root, 'add', 'AGENTS.md']);
    write('docs/data-contracts/orders.md', '# Orders Data Contract\n', root);
    write('scratch-report.md', '# Scratch\n\nSee [missing](missing.md).\n', root);

    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const codes = report.warnings.map((warning) => warning.code);
    assert(codes.includes('missing-data-contract-index'));
    assert(codes.includes('missing-metadata'));
    assert(!report.warnings.some((warning) => warning.path === 'scratch-report.md'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('keeps empty git repositories on the filtered git file list', () => {
  const root = makeRepo({
    'scratch-report.md': '# Scratch\n\nSee [missing](missing.md).\n',
  });

  try {
    execFileSync('git', ['-C', root, 'init', '-q']);

    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(!report.warnings.some((warning) => warning.path === 'scratch-report.md'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('warns instead of reporting OK when the audit finds no files to check', () => {
  const root = makeRepo({ 'src/index.js': 'export {};\n' });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.deepEqual(report.warnings.map((warning) => warning.code), ['nothing-audited']);
    assert.equal(renderTextReport(report).includes('OK: no actionable warnings.'), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('skips tracked files deleted from the working tree', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'docs/data-contracts/INDEX.md': '# Data Contracts\n\n- [Orders](orders.md)\n',
    'docs/data-contracts/orders.md': '# Orders Data Contract\n',
  });

  try {
    execFileSync('git', ['-C', root, 'init', '-q']);
    execFileSync('git', ['-C', root, 'add', 'AGENTS.md', 'docs/data-contracts/INDEX.md', 'docs/data-contracts/orders.md']);
    rmSync(resolve(root, 'docs/data-contracts/orders.md'), { force: true });

    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert(report.warnings.some((warning) => warning.code === 'broken-link'));
    assert(!report.warnings.some((warning) => warning.path === 'docs/data-contracts/orders.md'));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('handles reference-style links and balanced parentheses in inline links', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': [
      '# Project',
      '',
      'See [existing](docs/foo_(bar).md) and [missing][missing-ref].',
      '',
      '[missing-ref]: docs/missing_(route).md',
    ].join('\n'),
    'docs/foo_(bar).md': '# Existing\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const brokenLinks = report.warnings.filter((warning) => warning.code === 'broken-link');
    assert.equal(brokenLinks.length, 1);
    assert.equal(brokenLinks[0].message.includes('docs/missing_(route).md'), true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('ignores footnote definitions when checking reference-style links', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nText[^1]\n\n[^1]: This is not a link.\n',
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    assert.equal(report.summary.warningCount, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('reports broken link lines correctly in CRLF markdown files', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': ['# Project', '', 'Intro text.', 'See [missing docs](docs/missing.md).'].join('\r\n'),
  });

  try {
    const report = runDoctor({ repo: root, date: '2026-06-10' });
    const warning = report.warnings.find((item) => item.code === 'broken-link' && item.path === 'README.md');
    assert.equal(warning?.line, 4);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CLI rejects a --repo that is not a directory with one sentence', () => {
  for (const repo of [resolve(testDir, 'no-such-directory'), doctorScript]) {
    const result = spawnSync(process.execPath, [doctorScript, '--repo', repo], { encoding: 'utf8' });
    assert.equal(result.status, 2);
    assert.equal(result.stderr.trim(), `--repo is not an existing directory: ${repo}`);
  }
});

test('CLI json mode reports warnings but exits zero', () => {
  const root = makeRepo({
    'AGENTS.md': '# Agent Instructions\n',
    'README.md': '# Project\n\nSee [missing docs](docs/missing.md).\n',
  });

  try {
    const output = execFileSync(process.execPath, [doctorScript, '--repo', root, '--date', '2026-06-10', '--json'], {
      encoding: 'utf8',
    });
    const report = JSON.parse(output);
    assert.equal(report.mode, 'warning');
    assert.equal(report.summary.warningCount, 1);
    assert.equal(report.warnings[0].code, 'broken-link');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('decision memory warns above 1,000 physical lines with CRLF and a terminal newline', (t) => {
  const log = '# Decisions\r\n' + 'Notes\r\n'.repeat(999);
  const root = makeRepo({ 'docs/decisions.md': log });
  t.after(() => rmSync(root, { recursive: true, force: true }));

  assert.deepEqual(readDoctorJson(root).warnings, []);

  write('docs/decisions.md', log + 'One more note\r\n', root);
  const { mode, warnings } = readDoctorJson(root);
  assert.equal(mode, 'warning');
  assert.deepEqual(warnings.map(({ code, path }) => ({ code, path })), [
    { code: 'decision-log-length', path: 'docs/decisions.md' },
  ]);
});

test('decision memory recognizes visible same-file links before the records', (t) => {
  const root = makeRepo({
    'docs/decisions.md': decisionLog('- [Second][route]') + '\n[route]: ./decisions.md#adr-0782--use-green-folders\n',
  });
  t.after(() => rmSync(root, { recursive: true, force: true }));

  assert.deepEqual(readDoctorJson(root).warnings, []);
});

for (const [description, index, afterRecords] of [
  ['inside a fence', '~~~markdown\n- [First](#d-781-use-blue-folders)\n~~~', ''],
  ['after the records', '', '\n- [First](#d-781-use-blue-folders)\n'],
  ['in another file', '- [First](../README.md#d-781-use-blue-folders)', ''],
  ['an image destination', '![Diagram](#d-781-use-blue-folders)', ''],
  ['plain text', 'This is plain text ](#d-781-use-blue-folders).', ''],
  ['to an unrelated section', '- [Background](#background)\n\n## Background', ''],
]) {
  test('decision memory warns when its only index links are ' + description, (t) => {
    const root = makeRepo({
      'README.md': '# Project\n',
      'docs/decisions.md': decisionLog(index) + afterRecords,
    });
    t.after(() => rmSync(root, { recursive: true, force: true }));

    const { warnings } = readDoctorJson(root);
    assert.deepEqual(warnings.map(({ code, path }) => ({ code, path })), [
      { code: 'decision-log-index', path: 'docs/decisions.md' },
    ]);
  });
}

test('decision memory reports the later real heading and first declaration location', (t) => {
  const id = 'D-' + 781;
  const root = makeRepo({
    'docs/decisions.md': decisionLog('- [First](#d-781-use-blue-folders)') + '\n## ' + id + '\n',
  });
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const { warnings } = readDoctorJson(root);
  assert.deepEqual(warnings.map(({ code, path, line }) => ({ code, path, line })), [
    { code: 'duplicate-decision-id', path: 'docs/decisions.md', line: 29 },
  ]);
  assert.ok(warnings[0].message.includes(id));
  assert.ok(warnings[0].message.includes('docs/decisions.md:5'));
});

test('decision memory preserves the split index checks and accepts a redirect shim', (t) => {
  const filename = 'D' + 782 + '-blue-folders.md';
  const root = makeRepo({
    'docs/decisions.md': '# Decisions\n\nSee the [decision index](adr/INDEX.md).\n',
    'docs/adr/INDEX.md': '# Decisions\n\n- [Blue folders](' + filename + ')\n',
    ['docs/adr/' + filename]: readFileSync(resolve(decisionFixtures, 'split-record.md'), 'utf8'),
  });
  t.after(() => rmSync(root, { recursive: true, force: true }));

  assert.deepEqual(readDoctorJson(root).warnings, []);

  write('docs/adr/INDEX.md', '# Decisions\n', root);
  assert.deepEqual(readDoctorJson(root).warnings.map(({ code }) => code), ['unindexed-artifact']);

  rmSync(resolve(root, 'docs/adr/INDEX.md'));
  assert.deepEqual(readDoctorJson(root).warnings.map(({ code }) => code).sort(), ['broken-link', 'missing-adr-index']);
});

test('decision memory compares exact IDs across both split directories and the single log', (t) => {
  const id = 'ADR-' + String(783).padStart(4, '0');
  const first = id + '-blue-folders.md';
  const later = id + '-green-folders.md';
  const distinct = 'ADR-' + 783 + '-yellow-folders.md';
  const record = readFileSync(resolve(decisionFixtures, 'split-record.md'), 'utf8');
  const root = makeRepo({
    ['docs/adr/' + first]: record,
    'docs/adr/INDEX.md': '# Decisions\n\n- [Blue folders](' + first + ')\n',
    ['docs/adrs/' + later]: record,
    ['docs/adrs/' + distinct]: record,
    'docs/adrs/INDEX.md': '# Decisions\n\n- [Green folders](' + later + ')\n- [Yellow folders](' + distinct + ')\n',
    'docs/decisions.md': '# Decisions\n\n## ' + id + ' ###\n',
  });
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const { warnings } = readDoctorJson(root);
  assert.deepEqual(warnings.map(({ code, path, line }) => ({ code, path, line })), [
    { code: 'duplicate-decision-id', path: 'docs/adrs/' + later, line: undefined },
    { code: 'duplicate-decision-id', path: 'docs/decisions.md', line: 3 },
  ]);
  assert.ok(warnings.every(({ message }) => message.includes('docs/adr/' + first)));
});

test('warns about a repeated ID in split decisions that are named by number only', (t) => {
  const record = readFileSync(resolve(decisionFixtures, 'split-record.md'), 'utf8');
  const root = makeRepo({
    'docs/adr/INDEX.md': '# Index\n\n- [A](001-blue.md)\n- [B](001-green.md)\n- [C](2026-01-02-red.md)\n- [D](2026-03-04-grey.md)\n',
    'docs/adr/001-blue.md': record,
    'docs/adr/001-green.md': record,
    'docs/adr/2026-01-02-red.md': record,
    'docs/adr/2026-03-04-grey.md': record,
  });
  t.after(() => rmSync(root, { recursive: true, force: true }));

  assert.deepEqual(readDoctorJson(root).warnings.map(({ code, path }) => ({ code, path })), [
    { code: 'duplicate-decision-id', path: 'docs/adr/001-green.md' },
  ]);
});

const ciFile = 'jobs:\n  test:\n    steps:\n      - run: node --test checks/*.test.mjs\n      # - run: node checks/retired.mjs\n';
const workerTest = "test('rejects a query outside the worker', () => {});\n";
const workerGuard = 'Guard: `checks/worker.test.mjs#rejects a query outside the worker` runs as `node --test checks/*.test.mjs` in `.github/workflows/ci.yml`, blocks merge as `test`; seen failing on a query opened outside the worker';
const reviewGuard = 'Guard: review only: a person must judge the wording';
const debtFile = 'docs/decision-guard-debt.txt';

test('decision gate passes checked and review-only decisions in both layouts', (t) => {
  const root = makeGateRepo(t, {
    'docs/decisions.md': '# Decisions\n\n## D-1: Worker\n\n- **Guard:** ' + workerGuard.slice('Guard: '.length)
      + '\n\n## D-2 Tone\n\n**Guard**: review only: tone needs a reader; compare with the style examples\n',
    'docs/adr/INDEX.md': '# Index\n',
    'docs/adr/003-old-cache.md': '---\nstatus: superseded\n---\n\n# Old cache\n',
    'README.md': 'A dead link outside the index is not for this gate: [x](missing.md)\n',
  });

  const { status, output } = decisionGate(root);
  assert.equal(status, 0, output);
  assert.match(output, /2 active decisions, 0 without a guard/);
  assert.match(output, /declared, not proven/);
});

for (const [description, guard, expected] of [
  ['no guard', 'Nothing said.', /D-1 has no Guard line/],
  ['a guard only inside an example', '```markdown\n' + workerGuard + '\n```', /D-1 has no Guard line/],
  ['a check file that does not exist', workerGuard.replace('worker.test.mjs', 'missing.test.mjs'), /checks\/missing\.test\.mjs is not a tracked file/],
  ['a test name that is not in the check file', workerGuard.replace('rejects a', 'accepts a'), /does not run "accepts a query outside the worker"/],
  ['a gate file that does not exist', workerGuard.replace('ci.yml', 'other.yml'), /other\.yml is not a tracked file/],
  ['a command the gate file does not run', workerGuard.replace('`node --test checks/*.test.mjs`', '`node checks/worker.mjs`'), /ci\.yml does not run "node checks\/worker\.mjs"/],
  ['a command that is commented out', workerGuard.replace('`node --test checks/*.test.mjs`', '`node checks/retired.mjs`'), /ci\.yml does not run "node checks\/retired\.mjs"/],
  ['a document named as the check', workerGuard.replace(/`checks[^`]*`/, '`README.md`'), /README\.md is a document/],
  ['a check without the bad case it failed on', workerGuard.replace(/seen failing on .*/, 'seen failing on TBD'), /D-1 .*bad case/],
  ['a check that does not say what it blocks', workerGuard.replace(', blocks merge as `test`', ''), /D-1 .*not in a known form/],
  ['a check that is a text file', workerGuard.replace(/`checks[^`]*`/, '`checks/notes.txt`'), /notes\.txt is a document/],
  ['a named test that is skipped', workerGuard.replace('worker.test.mjs#rejects', 'skipped.test.mjs#rejects'), /skipped\.test\.mjs does not run "rejects a query outside the worker"/],
  ['an open part without an issue', 'Guard: open: second platform\n\nOwner approval: 2026-06-02, chat: "later"', /D-1 .*without an issue/],
  ['an open part that only looks like it names an issue', 'Guard: open: node-20 is missing\n\nOwner approval: 2026-06-02, chat: "later"', /D-1 .*without an issue/],
  ['free text', 'Guard: we have tests for this', /D-1 .*not in a known form/],
  ['review only without a reason', 'Guard: review only', /D-1 .*without a reason/],
  ['review only without a reason above another field', 'Guard: review only\nConsequences: slower reads', /D-1 .*without a reason/],
  ['review only with a placeholder', 'Guard: review only: <reason>', /D-1 .*without a reason/],
  ['review only because a test is work', 'Guard: review only: too hard to test.', /D-1 .*without a reason/],
  ['a guard that is still open and no owner approval', 'Guard: open: second platform, issue 7', /D-1 .*Owner approval/],
]) {
  test('decision gate blocks a new decision with ' + description, (t) => {
    const root = makeGateRepo(t, {
      'checks/notes.txt': 'node --test checks/*.test.mjs\n',
      'checks/skipped.test.mjs': "test.skip('rejects a query outside the worker', () => {});\n",
    });
    write('docs/decisions.md', '# Decisions\n\n## D-1: Worker\n\n' + guard + '\n', root);

    const { status, output } = decisionGate(root);
    assert.equal(status, 1, output);
    assert.match(output, expected);
  });
}

for (const [description, workflow] of [
  ['its step is off', ciFile.replace('      - run: node --test', '      - if: false\n        run: node --test')],
  ['its step is off in expression form', ciFile.replace('      - run: node --test', '      - name: Tests\n        if: ${{ false }}\n        run: node --test')],
  ['its job is off', ciFile.replace('    steps:', '    if: false\n    steps:')],
  ['its step may fail', ciFile.replace('*.test.mjs\n', '*.test.mjs\n        continue-on-error: true\n')],
  ['its step is off under a quoted key', ciFile.replace('      - run: node --test', '      - "if": false\n        run: node --test')],
  ['its step is off and a comment says why', ciFile.replace('      - run: node --test', '      - if: false # slow\n        run: node --test')],
  ['its job may fail', ciFile.replace('    steps:', '    continue-on-error: true\n    steps:')],
  ['its command stands only in an environment value', ciFile.replace('      - run: node --test', '      - run: echo ok\n        env:\n          CHECK: node --test')],
  ['its command stands only behind a comment sign', ciFile.replace('run: node --test', 'run: echo ok # node --test')],
  ['its failure is thrown away', ciFile.replace('*.test.mjs\n', '*.test.mjs || true\n')],
]) {
  test('decision gate blocks a guard when ' + description, (t) => {
    const root = makeGateRepo(t, { 'docs/adr/D-1-worker.md': workerGuard + '\n' });
    assert.equal(decisionGate(root).status, 0);

    write('.github/workflows/ci.yml', workflow, root);
    const { status, output } = decisionGate(root);
    assert.equal(status, 1, output);
    assert.match(output, /D-1 .*ci\.yml does not run "node --test checks\/\*\.test\.mjs"/);
  });
}

for (const [description, workflow] of [
  ['a step condition that starts with false', ciFile.replace('      - run: node --test', '      - if: ${{ false == inputs.skip_checks }}\n        run: node --test')],
  ['a job that may fail only under a condition', ciFile.replace('    steps:', '    continue-on-error: ${{ true == inputs.trial }}\n    steps:')],
  ['a quoted run key', ciFile.replace('- run: node --test', '- "run": node --test')],
  ['an option named skip before the command', ciFile.replace('run: node --test', 'run: npm run build -- --skip-docs && node --test')],
]) {
  test('decision gate accepts ' + description, (t) => {
    const root = makeGateRepo(t, { 'docs/adr/D-1-worker.md': workerGuard + '\n', '.github/workflows/ci.yml': workflow });
    const { status, output } = decisionGate(root);
    assert.equal(status, 0, output);
  });
}

test('decision gate accepts a command inside a longer script beside a switched-off step', (t) => {
  const root = makeGateRepo(t, {
    'docs/adr/D-1-worker.md': workerGuard + '\n',
    '.github/workflows/ci.yml': 'jobs:\n  test:\n    steps:\n      - if: false\n        run: echo off\n      - name: Tests\n        run: |\n          if true; then\n            node --test checks/*.test.mjs\n          fi\n      - run: echo soft\n        continue-on-error: true\n',
  });
  const { status, output } = decisionGate(root);
  assert.equal(status, 0, output);
});

for (const [description, files, expected] of [
  ['an active record in another decision folder', { 'packages/api/decisions/0002-cache.md': '# Cache\n' }, /0002 has no Guard line \(packages\/api\/decisions\/0002-cache\.md\)/],
  ['an active log section without an ID', { 'docs/decisions.md': '# Decisions\n\n## D-7: Tone\n\nStatus: Active\n\nGuard: review only: a person must judge it\n\n## Use a cache\n\nStatus: Active\n' }, /docs\/decisions\.md holds a decision without an ID/],
  ['an active log section without an ID before the first record', { 'docs/decisions.md': '# Decisions\n\n## Use a cache\n\nStatus: Active\n\n## D-7: Tone\n\nGuard: review only: a person must judge it\n' }, /docs\/decisions\.md holds a decision without an ID/],
  ['an index row without a record', { 'docs/adr/INDEX.md': '| ID | Status |\n|---|---|\n| D-1 | Active |\n| D-9 | Active |\n' }, /INDEX\.md lists D-9, but there is no such record/],
  ['an index link without a record', { 'docs/adr/INDEX.md': '- [Cache](009-cache.md)\n' }, /INDEX\.md lists docs\/adr\/009-cache\.md, but there is no such record/],
  ['an ID that is used twice', { 'docs/adrs/D-1-other.md': '# Other\n\nGuard: review only: a person must judge it\n' }, /D-1 is declared more than once/],
  ['a record that is only proposed while the index calls it active', { 'docs/adr/INDEX.md': '| ID | Status |\n|---|---|\n| D-2 | Active |\n', 'docs/adr/D-2-cache.md': '# Cache\n\nStatus: Proposed\n' }, /INDEX\.md calls D-2 "Active", its record does not/],
  ['an index that calls an active record proposed', { 'docs/adr/INDEX.md': '| ID | Status |\n|---|---|\n| D-1 | Proposed |\n' }, /INDEX\.md calls D-1 "Proposed", its record does not/],
  ['an index row that links to another record', { 'docs/adr/INDEX.md': '| ID | Status | Detail |\n|---|---|---|\n| D-1 | Active | [D-1](D-2-tone.md) |\n', 'docs/adr/D-2-tone.md': reviewGuard + '\n' }, /INDEX\.md links D-1 to another record/],
  ['an index row that links to another section of the log', { 'docs/decisions.md': '| ID | Status | Detail |\n|---|---|---|\n| D-7 | Active | [D-7](#d-8-style) |\n\n## D-7: Tone\n\n' + reviewGuard + '\n\n## D-8: Style\n\n' + reviewGuard + '\n' }, /decisions\.md links D-7 to another record/],
  ['an ID that two logs share', { 'docs/decisions.md': '## D-7: Tone\n\n' + reviewGuard + '\n', 'packages/api/decisions.md': '## D-7: Cache\n\n' + reviewGuard + '\n' }, /D-7 is declared more than once: docs\/decisions\.md and packages\/api\/decisions\.md/],
]) {
  test('decision gate blocks ' + description + ', also beside a good record', (t) => {
    const root = makeGateRepo(t, { 'docs/adr/D-1-worker.md': workerGuard + '\n' });
    assert.equal(decisionGate(root).status, 0);

    for (const [file, text] of Object.entries(files)) write(file, text, root);
    git(root, 'add', '-A');
    const { status, output } = decisionGate(root);
    assert.equal(status, 1, output);
    assert.match(output, expected);
  });
}

test('decision gate lets an old log with a dead background link adopt it', (t) => {
  const root = makeGateRepo(t, { 'docs/decisions.md': 'See the [guide](guide.md).\n\n| ID | Status |\n|---|---|\n| D-1 | Active |\n\n## D-1: Worker\n\nBackground: [notes](notes.md), [older rule](adr/D-0-old.md)\n' });
  write(debtFile, 'D-1\n', root);
  git(root, 'add', '-A');
  const { status, output } = decisionGate(root);
  assert.equal(status, 0, output);
});

test('decision gate follows a record that moves from the log to its own file', (t) => {
  const root = makeGateRepo(t, { 'docs/decisions.md': '| ID | Status |\n|---|---|\n| D-1 | Active |\n\n## D-1: Worker\n\n' + workerGuard + '\n' });
  write('docs/decisions.md', '# Decisions\n\nSee the [index](adr/INDEX.md).\n', root);
  write('docs/adr/INDEX.md', '| ID | Status | Detail |\n|---|---|---|\n| D-1 | Active | [D-1](D-1-worker.md) |\n', root);
  write('docs/adr/D-1-worker.md', '## D-1: Worker\n\n' + workerGuard + '\n', root);

  const { status, output } = decisionGate(root);
  assert.equal(status, 0, output);
});

test('decision gate passes the decisions of this repository', () => {
  assert.deepEqual(runDecisionGate({ repo: resolve(testDir, '..'), base: 'HEAD' }).failures, []);
});

test('decision gate blocks when the named check is deleted later', (t) => {
  const root = makeGateRepo(t, { 'docs/decisions.md': '# Decisions\n\n## D-1: Worker\n\n' + workerGuard + '\n' });
  rmSync(resolve(root, 'checks/worker.test.mjs'));

  const { status, output } = decisionGate(root);
  assert.equal(status, 1);
  assert.match(output, /checks\/worker\.test\.mjs is not a tracked file/);
});

test('decision gate lets an old repository adopt it with a list of its unguarded decisions', (t) => {
  const root = makeOldRepo(t);

  const before = decisionGate(root);
  assert.equal(before.status, 1);
  assert.match(before.output, /docs\/decision-guard-debt\.txt with 001 002 003\./);

  write(debtFile, '001\n002\n003\n', root);
  const after = decisionGate(root);
  assert.equal(after.status, 0, after.output);
  assert.match(after.output, /3 active decisions, 3 without a guard 001, 002, 003/);
});

test('decision gate does not let the adoption list take a decision from the same change', (t) => {
  const root = makeOldRepo(t);
  write('docs/adr/004-new.md', activeRecord('New'), root);
  write(debtFile, '001\n002\n003\n004\n', root);

  const { status, output } = decisionGate(root);
  assert.equal(status, 1);
  assert.match(output, /004 is new or changed/);
  assert.doesNotMatch(output, /00[123] is new or changed/);
});

test('decision gate keeps a listed decision on the list when only its review date or line endings change', (t) => {
  const root = makeOldRepo(t, '001\n002\n003\n');
  write('docs/adr/001-rule.md', '---\r\nlast_reviewed: 2026-06-01\r\nstatus: active\r\n---\r\n\r\n# Rule 001\r\n', root);

  const { status, output } = decisionGate(root);
  assert.equal(status, 0, output);
});

test('decision gate takes a listed decision off the list once its text changes', (t) => {
  const root = makeOldRepo(t, '001\n002\n003\n');
  write('docs/adr/001-rule.md', activeRecord('Rule 001') + '\nExcept on one platform.\n', root);

  const { status, output } = decisionGate(root);
  assert.equal(status, 1);
  assert.match(output, /001 is new or changed/);
});

test('decision gate does not let a guarded decision return to the list', (t) => {
  const root = makeOldRepo(t, null, { 'docs/adr/003-rule.md': activeRecord('Rule 003') + '\n' + workerGuard + '\n' });
  write('docs/adr/003-rule.md', activeRecord('Rule 003'), root);
  write(debtFile, '001\n002\n003\n', root);

  const { status, output } = decisionGate(root);
  assert.equal(status, 1);
  assert.match(output, /003 is new or changed/);
});

test('decision gate does not let an unguarded decision that was missing from the list join it later', (t) => {
  const root = makeOldRepo(t, '001\n002\n');
  write(debtFile, '001\n002\n003\n', root);

  const { status, output } = decisionGate(root);
  assert.equal(status, 1);
  assert.match(output, /003 is new or changed/);
});

test('decision gate makes the list shorter when a listed decision gets its guard', (t) => {
  const root = makeOldRepo(t, '001\n002\n003\n');
  write('docs/adr/001-rule.md', activeRecord('Rule 001') + '\n' + workerGuard + '\n', root);
  const stale = decisionGate(root);
  assert.equal(stale.status, 1);
  assert.match(stale.output, /remove 001 from docs\/decision-guard-debt\.txt/i);

  write(debtFile, '002\n003\n', root);
  const shorter = decisionGate(root);
  assert.equal(shorter.status, 0, shorter.output);
});

test('decision gate takes a retired decision off the list', (t) => {
  const root = makeOldRepo(t, '001\n002\n003\n');
  write('docs/adr/001-rule.md', '---\nstatus: deprecated\n---\n\n# Rule 001\n\nOwner approval: 2026-06-02, review thread: "drop it"\n', root);
  const stale = decisionGate(root);
  assert.equal(stale.status, 1);
  assert.match(stale.output, /001 is not an active decision: remove 001/);

  write(debtFile, '002\n003\n', root);
  const { status, output } = decisionGate(root);
  assert.equal(status, 0, output);
});

const openGuard = 'Guard: open: second platform, issue 7';
const firstApproval = 'Owner approval: 2026-01-01, planning call: "use the worker"';
for (const [description, before, after] of [
  ['its check is swapped for review', workerGuard, reviewGuard],
  ['it is retired', workerGuard, workerGuard + '\n\nStatus: deprecated'],
  ['a finished part is reopened', workerGuard, workerGuard + '\n' + openGuard],
  ['an open part disappears without a check', workerGuard + '\n' + openGuard, workerGuard],
  ['the line right below its status changes', 'Status: active\nAlways use it.\n\n' + reviewGuard, 'Status: active\nNever use it.\n\n' + reviewGuard],
  ['its text changes and review is its only guard', reviewGuard, reviewGuard + '\n\nExcept on one platform.'],
]) {
  test('decision gate asks for the words of the owner when ' + description, (t) => {
    const path = 'docs/adr/D-1-worker.md';
    const root = makeGateRepo(t, { [path]: '# Worker\n\n' + before + '\n\n' + firstApproval + '\n' });
    const changed = '# Worker\n\n' + after + '\n\n' + firstApproval + '\n';

    write(path, changed, root);
    const silent = decisionGate(root);
    assert.equal(silent.status, 1, silent.output);
    assert.match(silent.output, /D-1 .*Owner approval/);

    write(path, changed + 'Owner approval: agreed with the owner\n', root);
    assert.equal(decisionGate(root).status, 1, 'an approval without date and quote does not count');

    write(path, changed + 'Owner approval: 2026-06-02, review thread: "yes, do that"\n', root);
    const approved = decisionGate(root);
    assert.equal(approved.status, 0, approved.output);
  });
}

test('decision gate shows an open part until a check closes it', (t) => {
  const path = 'docs/adr/D-1-worker.md';
  const root = makeGateRepo(t, { [path]: '# Worker\n\n' + workerGuard + '\n' + openGuard + '\n' });
  assert.match(decisionGate(root).output, /D-1 is still open: second platform, issue 7/);

  const secondGuard = workerGuard + ' on the second platform';
  write(path, '# Worker\n\n' + workerGuard + '\n' + secondGuard + ', issue 70\n', root);
  const unrelated = decisionGate(root);
  assert.equal(unrelated.status, 1, 'a check for another issue does not close the part');
  assert.match(unrelated.output, /D-1 .*Owner approval/);

  write(path, '# Worker\n\n' + workerGuard + '\n' + secondGuard + ', issue 7\n', root);
  const { status, output } = decisionGate(root);
  assert.equal(status, 0, output);
  assert.doesNotMatch(output, /still open/);
});

test('decision gate blocks a guard whose status the host does not require', (t) => {
  const root = makeGateRepo(t, {
    'docs/adr/D-1-worker.md': workerGuard + '\n',
    'docs/adr/D-2-speed.md': workerGuard.replace('merge as `test`', 'release') + '\n',
    'docs/adr/D-3-tone.md': reviewGuard + '\n',
  });
  const failures = (...names) => runDecisionGate({ repo: root, base: 'base', requiredChecks: new Set(names) }).failures;

  assert.deepEqual(failures('test', 'lint'), []);
  const missing = failures('lint');
  assert.equal(missing.length, 1);
  assert.match(missing[0], /^D-1 .*does not require the status "test"/);
  assert.match(decisionGate(root).output, /nobody asked the host/);
});

test('reads required checks from rulesets and from branch protection', () => {
  const answers = {
    'rules/branches/release%2F1?per_page=100': [
      { type: 'deletion' },
      { type: 'required_status_checks', parameters: { required_status_checks: [{ context: 'test' }, { context: 'lint' }] } },
    ],
    'branches/release%2F1': { protection: { required_status_checks: { contexts: ['secrets'] } } },
  };

  assert.deepEqual([...requiredCheckNames((path) => answers[path], 'release/1')].sort(), ['lint', 'secrets', 'test']);
});

test('decision gate blocks a deleted active decision', (t) => {
  const root = makeGateRepo(t, { 'README.md': '# Project\n', 'docs/adr/D-1-worker.md': workerGuard + '\n', 'docs/adr/D-2-tone.md': reviewGuard + '\n' });
  rmSync(resolve(root, 'docs/adr/D-1-worker.md'));

  const { status, output } = decisionGate(root);
  assert.equal(status, 1);
  assert.match(output, /D-1 was active .*mark it superseded/i);
});

test('decision gate compares with the branch point, not with later work on the base branch', (t) => {
  const root = makeOldRepo(t, '001\n002\n003\n');
  git(root, 'switch', '-q', '-c', 'feature');
  git(root, 'switch', '-q', 'base');
  write('docs/adr/001-rule.md', activeRecord('Rule 001') + '\n' + workerGuard + '\n', root);
  write(debtFile, '002\n003\n', root);
  commit(root);
  git(root, 'switch', '-q', 'feature');

  const { status, output } = decisionGate(root);
  assert.equal(status, 0, output);
});

for (const [description, files] of [
  ['a log without recognizable headings', { 'docs/decisions.md': '# Decisions\n\n## We use a worker\n\nAlways.\n' }],
  ['a folder that holds only an index', { 'docs/adr/INDEX.md': '# Index\n' }],
]) {
  test('decision gate fails instead of passing on ' + description, (t) => {
    const { status, output } = decisionGate(makeGateRepo(t, files));
    assert.equal(status, 1, output);
    assert.match(output, /no decision was recognized/i);
  });
}

test('decision gate passes a repository without decision memory and says so', (t) => {
  const { status, output } = decisionGate(makeGateRepo(t, {}));
  assert.equal(status, 0, output);
  assert.match(output, /0 active decisions/);
});

test('decision gate stops when it cannot compare with the base', (t) => {
  const root = makeGateRepo(t, {});
  const unknown = decisionGate(root, 'origin/missing');
  assert.equal(unknown.status, 2);
  assert.match(unknown.output, /Cannot compare with origin\/missing/);

  const offline = spawnSync(process.execPath, [doctorScript, '--repo', root, '--decision-gate', 'base', '--required-on', 'base'], {
    encoding: 'utf8',
    env: { ...process.env, GH_HOST: 'github.invalid', GH_ENTERPRISE_TOKEN: 'none', GITHUB_REPOSITORY: 'upstream/project' },
  });
  assert.equal(offline.status, 2, offline.stdout + offline.stderr);
  assert.match(offline.stderr, /Could not ask GitHub for repos\/upstream\/project\/rules\/branches\/base.*not a breach.*again/);

  const omitted = spawnSync(process.execPath, [doctorScript, '--repo', root, '--decision-gate'], { encoding: 'utf8' });
  assert.equal(omitted.status, 2);
});

function activeRecord(title) {
  return '---\nstatus: active\n---\n\n# ' + title + '\n';
}

function makeGateRepo(t, files) {
  const root = makeRepo({ 'README.md': '# Project\n', '.github/workflows/ci.yml': ciFile, 'checks/worker.test.mjs': workerTest, ...files });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  git(root, 'init', '-q', '-b', 'base');
  commit(root);
  return root;
}

function makeOldRepo(t, debt, changedFiles = {}) {
  return makeGateRepo(t, {
    'docs/adr/INDEX.md': '# Index\n',
    'docs/adr/001-rule.md': activeRecord('Rule 001'),
    'docs/adr/002-rule.md': activeRecord('Rule 002'),
    'docs/adr/003-rule.md': activeRecord('Rule 003'),
    ...(debt ? { [debtFile]: debt } : {}),
    ...changedFiles,
  });
}

function commit(root) {
  git(root, 'add', '-A');
  git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'change');
}

function git(root, ...args) {
  execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
}

function decisionGate(root, base = 'base') {
  const { status, stdout, stderr } = spawnSync(process.execPath, [doctorScript, '--repo', root, '--decision-gate', base], { encoding: 'utf8' });
  return { status, output: stdout + stderr };
}

function decisionLog(index) {
  return readFileSync(resolve(decisionFixtures, 'single-log.md'), 'utf8')
    .replaceAll('{{index}}', index)
    .replaceAll('{{short}}', 'D-' + 781)
    .replaceAll('{{adr}}', 'ADR-' + String(782).padStart(4, '0'));
}

function readDoctorJson(root) {
  return JSON.parse(execFileSync(process.execPath, [doctorScript, '--repo', root, '--date', '2026-06-10', '--json'], {
    encoding: 'utf8',
  }));
}

function makeRepo(files) {
  const root = mkdtempSync(resolve(tmpdir(), 'heb-doctor-'));
  for (const [file, contents] of Object.entries(files)) {
    write(file, contents, root);
  }
  return root;
}

function write(file, contents, root) {
  const target = resolve(root, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, contents);
}
