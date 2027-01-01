#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ruleGit, ruleReviewNeeded } from './rule-lookup.mjs';

const currentScript = fileURLToPath(import.meta.url);
export const repoRoot = resolve(dirname(currentScript), '..');
export const stickyMarker = '<!-- agent-inbox:v1 -->';
export const defaultStatusContext = 'agent-inbox-clean';
export const defaultAttentionLabel = 'agent-attention';
const hostedRuleReviewerId = 'BOT_kgDOC98s_g';
const hostedSummaryMarker = '<!-- codex-pull-request-review-summary -->';
export const canonicalWorkflowRunProducers = Object.freeze({
  signal: Object.freeze({
    name: 'PR Agent Inbox Signal',
    path: '.github/workflows/pr-agent-inbox-signal.yml',
    events: Object.freeze(['pull_request_review', 'pull_request_review_comment']),
    titlePrefix: 'PR Agent Inbox Signal #',
  }),
  templateFitness: Object.freeze({
    name: 'Template Fitness',
    path: '.github/workflows/template-fitness.yml',
    workflowId: 280258753,
    events: Object.freeze(['pull_request', 'push']),
  }),
});

const prViewFields = [
  'author',
  'number',
  'url',
  'state',
  'title',
  'isDraft',
  'reviewDecision',
  'mergeStateStatus',
  'statusCheckRollup',
  'latestReviews',
  'headRefOid',
  'headRefName',
  'baseRefName',
  'baseRefOid',
  'isCrossRepository',
  'labels',
];

export function parseArgs(argv = process.argv.slice(2)) {
  const options = {
    repo: null,
    pr: null,
    json: false,
    format: 'summary',
    assertClean: false,
    assertNoAgentAttention: false,
    refresh: false,
    updateComment: false,
    syncLabel: false,
    ensureLabel: false,
    publishStatus: false,
    reconcile: false,
    resolveTargets: false,
    validateTarget: null,
    eventName: process.env.GITHUB_EVENT_NAME ?? null,
    eventPath: process.env.GITHUB_EVENT_PATH ?? null,
    ignoreChecks: [defaultStatusContext],
    requiredChecks: [],
    allowPendingChecks: false,
    statusContext: defaultStatusContext,
    attentionLabel: defaultAttentionLabel,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--repo') {
      index += 1;
      if (!argv[index]) throw new Error('--repo requires owner/name');
      options.repo = argv[index];
    } else if (arg === '--pr') {
      index += 1;
      if (!/^\d+$/.test(argv[index] ?? '')) throw new Error('--pr requires a pull request number');
      options.pr = Number(argv[index]);
    } else if (arg === '--json') {
      options.json = true;
    } else if (arg === '--format') {
      index += 1;
      if (!argv[index]) throw new Error('--format requires summary or markdown');
      options.format = argv[index];
    } else if (arg === '--assert-clean') {
      options.assertClean = true;
    } else if (arg === '--assert-no-agent-attention') {
      options.assertNoAgentAttention = true;
    } else if (arg === '--report-rule-review') {
      options.reportRuleReview = true;
    } else if (arg === '--refresh') {
      options.refresh = true;
    } else if (arg === '--update-comment') {
      options.updateComment = true;
    } else if (arg === '--sync-label') {
      options.syncLabel = true;
    } else if (arg === '--ensure-label') {
      options.ensureLabel = true;
    } else if (arg === '--publish-status') {
      options.publishStatus = true;
    } else if (arg === '--reconcile') {
      options.reconcile = true;
    } else if (arg === '--resolve-targets') {
      options.resolveTargets = true;
    } else if (arg === '--validate-target') {
      index += 1;
      if (!/^\d+$/.test(argv[index] ?? '')) throw new Error('--validate-target requires a pull request number');
      options.validateTarget = Number(argv[index]);
    } else if (arg === '--event-name') {
      index += 1;
      if (!argv[index]) throw new Error('--event-name requires a value');
      options.eventName = argv[index];
    } else if (arg === '--event-path') {
      index += 1;
      if (!argv[index]) throw new Error('--event-path requires a file');
      options.eventPath = argv[index];
    } else if (arg === '--ignore-check') {
      index += 1;
      if (!argv[index]) throw new Error('--ignore-check requires a check name');
      options.ignoreChecks.push(argv[index]);
    } else if (arg === '--required-check') {
      index += 1;
      if (!argv[index]) throw new Error('--required-check requires a check name');
      options.requiredChecks.push(argv[index]);
    } else if (arg === '--allow-pending-checks') {
      options.allowPendingChecks = true;
    } else if (arg === '--status-context') {
      index += 1;
      if (!argv[index]) throw new Error('--status-context requires a value');
      options.statusContext = argv[index];
      options.ignoreChecks.push(argv[index]);
    } else if (arg === '--attention-label') {
      index += 1;
      if (!argv[index]) throw new Error('--attention-label requires a label name');
      options.attentionLabel = argv[index];
    } else if (arg === '--help' || arg === '-h') {
      options.help = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!['summary', 'markdown'].includes(options.format)) throw new Error('--format must be summary or markdown');
  if (options.assertClean && options.assertNoAgentAttention) {
    throw new Error('--assert-clean and --assert-no-agent-attention are mutually exclusive');
  }
  if (options.refresh && options.assertClean) throw new Error('--refresh and --assert-clean are mutually exclusive');
  if (options.resolveTargets && options.pr) throw new Error('--resolve-targets does not accept --pr');
  if (options.resolveTargets && options.validateTarget) throw new Error('--resolve-targets and --validate-target are mutually exclusive');
  if (options.validateTarget && options.pr) throw new Error('--validate-target does not accept --pr');
  return options;
}

export function helpText() {
  return [
    'Usage: node scripts/pr-agent-inbox.mjs --pr <number> [--repo owner/name] [options]',
    '',
    'Computes the portable GitHub PR agent inbox state and optionally publishes it back to the PR.',
    '',
    'Common options:',
    '  --assert-clean          Exit nonzero when normalized clean=false.',
    '  --assert-no-agent-attention',
    '                          Exit nonzero for agent-actionable inbox items, but not waiting-only state.',
    '  --report-rule-review    Show rule review state without making it a gate.',
    '  --refresh               Publish state but exit zero for ordinary PR-attention findings.',
    '  --json                  Print the normalized JSON result.',
    '  --format markdown       Print the sticky inbox comment body.',
    '  --update-comment        Create or update the sticky PR comment.',
    '  --sync-label            Add/remove agent-attention from agent-actionable state.',
    '  --ensure-label          Create agent-attention if missing before syncing.',
    '  --publish-status        Publish agent-inbox-clean on the PR head SHA.',
    '  --reconcile             Publish pending, reread to a stable snapshot, then publish mutable outputs.',
    '  --validate-target <pr>  Revalidate one queued event target against current API state.',
    '  --ignore-check <name>   Ignore an exact status context or workflow/job tuple.',
    '  --required-check <name> Treat a check or workflow/job tuple as required.',
    '  --allow-pending-checks  Let pending required checks stay non-blocking for this run.',
  ].join('\n');
}

export class GhClient {
  constructor({ env = process.env, command = 'gh' } = {}) {
    this.env = env;
    this.command = command;
  }

  json(args, options = {}) {
    const text = this.text(args, options);
    if (!text.trim()) return null;
    return JSON.parse(text);
  }

  text(args, options = {}) {
    const result = spawnSync(this.command, args, {
      cwd: options.cwd ?? process.cwd(),
      encoding: 'utf8',
      env: this.env,
      shell: false,
      timeout: options.timeout ?? 60_000,
    });

    if (result.status !== 0) {
      if (options.allowError) return options.defaultValue ?? '';
      const stderr = result.stderr?.trim() || result.error?.message || `gh exited ${result.status}`;
      throw new Error(`gh ${args.join(' ')} failed: ${stderr}`);
    }

    return result.stdout ?? '';
  }
}

export function resolveInboxTargets(client, options, env = process.env) {
  const repo = options.repo ?? defaultRepo(client);
  const eventName = options.eventName ?? env.GITHUB_EVENT_NAME;
  const eventPath = options.eventPath ?? env.GITHUB_EVENT_PATH;
  if (!eventName || !eventPath) throw new Error('--resolve-targets requires an event name and event payload path');
  const event = options.eventPayload ?? JSON.parse(readFileSync(eventPath, 'utf8'));
  const targets = [];

  if (eventName === 'pull_request_target') {
    const allowed = new Set(['opened', 'reopened', 'synchronize', 'ready_for_review', 'converted_to_draft', 'edited']);
    if (!allowed.has(event.action)) return [];
    targets.push(event.pull_request?.number);
  } else if (eventName === 'issue_comment') {
    if (!isInboxCommentWakeup(client, repo, event)) return [];
    targets.push(event.issue?.number);
  } else if (eventName === 'workflow_dispatch') {
    const requested = String(event.inputs?.pr ?? '').trim();
    if (requested) {
      if (!/^\d+$/.test(requested)) throw new Error('workflow_dispatch pr must be a pull request number');
      targets.push(Number(requested));
    } else {
      // Manual recovery must include drafts. gh pr list --state open does so unless --draft is supplied.
      // This is the exact bounded recovery equivalent of `gh pr list --limit 101`.
      const open = client.json(['pr', 'list', '--repo', repo, '--state', 'open', '--limit', '101', '--json', 'number']);
      if (!Array.isArray(open)) throw new Error('Could not enumerate open pull requests');
      if (open.length > 100) throw new Error('Refusing to fan out to more than 100 open pull requests');
      targets.push(...open.map((pr) => pr.number));
    }
  } else if (eventName === 'workflow_run') {
    targets.push(...resolveWorkflowRunTargets(client, repo, event.workflow_run));
  } else {
    return [];
  }

  // Re-read current PR API state, retain drafts, and deduplicate before admitting any write job.
  const admitted = [];
  for (const pr of [...new Set(targets.filter(Number.isInteger))]) {
    const current = client.json(['pr', 'view', String(pr), '--repo', repo, '--json', 'number,state,isDraft']);
    if (current?.state === 'OPEN') admitted.push({ pr: current.number });
  }
  return admitted;
}

function collaboratorPermission(client, repo, login) {
  if (!login) return 'none';
  return client.text([
    'api', `repos/${repo}/collaborators/${login}/permission`, '--jq', '.permission',
  ], { allowError: true, defaultValue: 'none' }).trim() || 'none';
}

function isInboxCommentWakeup(client, repo, { action, issue, comment, sender }) {
  if (!issue?.pull_request || !['created', 'edited'].includes(action)) return false;
  if (comment?.user?.node_id === hostedRuleReviewerId && comment.body?.startsWith(hostedSummaryMarker)) {
    return action === 'created' || sender?.node_id === hostedRuleReviewerId;
  }
  return action === 'created' && comment?.body?.trim() === '/agent-inbox refresh'
    && ['admin', 'maintain', 'write'].includes(collaboratorPermission(client, repo, comment.user?.login));
}

export function validateInboxTarget(client, options, targetPr, env = process.env) {
  const repo = options.repo ?? defaultRepo(client);
  const eventName = options.eventName ?? env.GITHUB_EVENT_NAME;
  const eventPath = options.eventPath ?? env.GITHUB_EVENT_PATH;
  if (!eventName || !eventPath) throw new Error('--validate-target requires an event name and event payload path');
  const event = options.eventPayload ?? JSON.parse(readFileSync(eventPath, 'utf8'));
  let admitted = false;

  if (eventName === 'pull_request_target') {
    const allowed = new Set(['opened', 'reopened', 'synchronize', 'ready_for_review', 'converted_to_draft', 'edited']);
    admitted = allowed.has(event.action) && event.pull_request?.number === targetPr;
  } else if (eventName === 'issue_comment') {
    admitted = event.issue?.number === targetPr && isInboxCommentWakeup(client, repo, event);
  } else if (eventName === 'workflow_dispatch') {
    const requested = String(event.inputs?.pr ?? '').trim();
    if (requested && !/^\d+$/.test(requested)) throw new Error('workflow_dispatch pr must be a pull request number');
    admitted = requested ? Number(requested) === targetPr : true;
  } else if (eventName === 'workflow_run') {
    admitted = resolveWorkflowRunTargets(client, repo, event.workflow_run).includes(targetPr);
  }

  if (!admitted) return false;
  const current = client.json(['pr', 'view', String(targetPr), '--repo', repo, '--json', 'number,state,isDraft']);
  return current?.state === 'OPEN' && current.number === targetPr;
}

function resolveWorkflowRunTargets(client, repo, workflowRun = {}) {
  const producer = Object.values(canonicalWorkflowRunProducers).find((candidate) => candidate.name === workflowRun.name);
  if (!producer || !producer.events.includes(workflowRun.event)) return [];
  if (producer === canonicalWorkflowRunProducers.signal && workflowRun.conclusion !== 'success') return [];
  if (workflowRun.path !== producer.path) return [];

  const live = client.json(['api', `repos/${repo}/actions/workflows/${encodeURIComponent(producer.path)}`]);
  // workflow_id and workflow_run.path must both match the current canonical live object; name alone is not trust.
  if (live?.state !== 'active' || live?.path !== producer.path || Number(live?.id) !== Number(workflowRun.workflow_id)) return [];
  if (producer.workflowId && Number(live.id) !== producer.workflowId) return [];

  if (producer === canonicalWorkflowRunProducers.signal) {
    const match = new RegExp(`^${producer.titlePrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\d+)$`)
      .exec(String(workflowRun.display_title ?? ''));
    return match ? [Number(match[1])] : [];
  }

  if ((workflowRun.pull_requests ?? []).length > 100) {
    throw new Error('Refusing to fan out a workflow run to more than 100 pull requests');
  }
  const targets = (workflowRun.pull_requests ?? []).map((pr) => pr.number).filter(Number.isInteger);
  if (targets.length) return targets;

  // commit-to-open-PR fallback: the REST association may recover a producer payload with an empty PR array.
  const associated = client.json(['api', `repos/${repo}/commits/${workflowRun.head_sha}/pulls?per_page=100`]);
  if ((associated ?? []).length === 100) {
    const overflow = client.json(['api', `repos/${repo}/commits/${workflowRun.head_sha}/pulls?per_page=100&page=2`]);
    if ((overflow ?? []).length) throw new Error('Refusing a commit association with more than 100 pull requests');
  }
  return (associated ?? []).filter((pr) => pr.state === 'open').map((pr) => pr.number);
}

export function splitRepo(repo) {
  const match = /^([^/]+)\/([^/]+)$/.exec(repo ?? '');
  if (!match) throw new Error(`Repository must be owner/name, got: ${repo}`);
  return { owner: match[1], name: match[2] };
}

export function defaultRepo(client) {
  const repo = client.json(['repo', 'view', '--json', 'nameWithOwner']);
  if (!repo?.nameWithOwner) throw new Error('Could not infer repository; pass --repo owner/name');
  return repo.nameWithOwner;
}

export function fetchInboxData(client, options) {
  const repo = options.repo ?? defaultRepo(client);
  const { owner, name } = splitRepo(repo);
  const pr = options.pr;
  if (!pr) throw new Error('--pr is required');

  const prView = client.json([
    'pr',
    'view',
    String(pr),
    '--repo',
    repo,
    '--json',
    prViewFields.join(','),
  ]);

  const reviewThreads = fetchReviewThreads(client, { owner, name, pr });
  const reviews = fetchRestPages(client, `repos/${owner}/${name}/pulls/${pr}/reviews`);
  let issueComments = [];
  let ruleScope;
  try {
    ruleScope = fetchRuleScope(repo, prView);
    if (ruleScope.needed) issueComments = fetchIssueComments(client, { owner, name, pr });
  } catch {
    ruleScope = { error: 'Waiting: GitHub review evidence is unavailable' };
  }
  const branchProtection = prView?.baseRefName
    ? fetchBranchProtection(client, { owner, name, branch: prView.baseRefName })
    : null;

  return {
    repo,
    owner,
    name,
    pr,
    prView,
    reviewThreads,
    reviews,
    issueComments,
    ruleScope,
    branchProtection,
  };
}

export function fetchReviewThreads(client, { owner, name, pr }) {
  const query = `
    query($owner: String!, $name: String!, $number: Int!, $cursor: String) {
      repository(owner: $owner, name: $name) {
        pullRequest(number: $number) {
          reviewThreads(first: 100, after: $cursor) {
            pageInfo { hasNextPage endCursor }
            nodes {
              id
              isResolved
              isOutdated
              path
              line
              startLine
              comments(first: 1) {
                nodes {
                  id
                  url
                  body
                  path
                  line
                  originalLine
                  author { login }
                  pullRequestReview { id }
                }
              }
            }
          }
        }
      }
    }
  `;

  const nodes = [];
  let cursor = null;
  for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
    const args = [
      'api',
      'graphql',
      '-f',
      `query=${query}`,
      '-f',
      `owner=${owner}`,
      '-f',
      `name=${name}`,
      '-F',
      `number=${pr}`,
    ];
    if (cursor) args.push('-f', `cursor=${cursor}`);

    const response = client.json(args);
    const page = response?.data?.repository?.pullRequest?.reviewThreads
      ?? response?.repository?.pullRequest?.reviewThreads;
    if (response?.errors?.length || !Array.isArray(page?.nodes)
      || page.nodes.some((node) => typeof node?.isResolved !== 'boolean')
      || typeof page.pageInfo?.hasNextPage !== 'boolean') throw new Error('Incomplete review threads');
    nodes.push(...page.nodes);
    if (!page.pageInfo.hasNextPage) return nodes;
    if (!page.pageInfo.endCursor || page.pageInfo.endCursor === cursor) throw new Error('Incomplete review thread pagination');
    cursor = page.pageInfo.endCursor;
  }
  throw new Error('Refusing to fetch more than 100 pages of review threads');
}

export function fetchIssueComments(client, { owner, name, pr }) {
  const query = `
    query($owner: String!, $name: String!, $number: Int!, $cursor: String) {
      repository(owner: $owner, name: $name) {
        pullRequest(number: $number) {
          comments(first: 100, after: $cursor) {
            pageInfo { hasNextPage endCursor }
            nodes {
              body
              lastEditedAt
              author { login ... on Node { id } }
              editor { ... on Node { id } }
            }
          }
        }
      }
    }
  `;

  const nodes = [];
  let cursor = null;
  for (let pageNumber = 0; pageNumber < 100; pageNumber += 1) {
    const args = [
      'api', 'graphql', '-f', `query=${query}`, '-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `number=${pr}`,
    ];
    if (cursor) args.push('-f', `cursor=${cursor}`);
    const response = client.json(args);
    const page = response?.data?.repository?.pullRequest?.comments
      ?? response?.repository?.pullRequest?.comments;
    if (response?.errors?.length || !Array.isArray(page?.nodes)
      || page.nodes.some((node) => !node || !Object.hasOwn(node, 'editor'))
      || typeof page.pageInfo?.hasNextPage !== 'boolean') throw new Error('Incomplete issue comments');
    nodes.push(...page.nodes);
    if (!page.pageInfo.hasNextPage) return nodes;
    if (!page.pageInfo.endCursor || page.pageInfo.endCursor === cursor) throw new Error('Incomplete issue comment pagination');
    cursor = page.pageInfo.endCursor;
  }
  throw new Error('Refusing to fetch more than 100 pages of issue comments');
}

export function fetchRestPages(client, path) {
  const rows = [];
  for (let page = 1; page <= 100; page += 1) {
    const separator = path.includes('?') ? '&' : '?';
    const data = client.json(['api', `${path}${separator}per_page=100&page=${page}`]);
    if (!Array.isArray(data)) throw new Error(`Invalid GitHub response for ${path}`);
    rows.push(...data);
    if (data.length < 100) return rows;
  }
  throw new Error(`Refusing to fetch more than 100 pages from ${path}`);
}

function fetchRuleScope(repo, { baseRefOid: base, headRefOid: head } = {}) {
  const oid = /^[a-f0-9]{40}$/;
  if (!oid.test(base) || !oid.test(head) || !/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    return { error: 'Waiting: exact base or head unavailable' };
  }
  try {
    // Read Git objects only. The publisher keeps executing its trusted checkout.
    for (const revision of new Set([base, head])) {
      if (!ruleGit(repoRoot, ['cat-file', '-t', revision], 128).trim()) {
        ruleGit(repoRoot, ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential',
          'fetch', '--no-tags', '--no-recurse-submodules', '--no-write-fetch-head',
          `https://github.com/${repo}.git`, revision]);
      }
    }
    return { needed: ruleReviewNeeded(repoRoot, base, head) };
  } catch {
    return { error: 'Waiting: rule lookup failed. Run it on this head for the file and line' };
  }
}

function completedHostedReview(comment, head) {
  if (comment?.author?.id !== hostedRuleReviewerId || !comment.author.login) return false;
  if (comment.editor === null ? Boolean(comment.lastEditedAt) : comment.editor?.id !== hostedRuleReviewerId) return false;
  const [marker, line] = (comment.body ?? '').split(/\r?\n/, 2);
  const state = /^<!-- codex-review-state:v1 (\{.*\}) -->$/.exec(line);
  if (marker !== hostedSummaryMarker || !state) return false;
  try {
    const code = JSON.parse(state[1])?.code_review;
    return code?.commit_sha === head && code.status === 'completed'
      && typeof code.has_any_findings === 'boolean' && typeof code.has_unresolved_findings === 'boolean';
  } catch {
    return false;
  }
}

function ruleReview({ ruleScope, reviewThreads, reviews, issueComments, prView }) {
  if (ruleScope?.error) return { waiting: ruleScope.error };
  if (!Array.isArray(reviewThreads) || reviewThreads.some((thread) => thread.isResolved !== true)) {
    return { waiting: 'Waiting: open review thread or missing thread evidence' };
  }
  if (ruleScope?.needed === false) return { ready: 'No rules need review' };
  const author = prView.author;
  if (ruleScope?.needed !== true || !prView.headRefOid || !author?.login || !author.id || !Array.isArray(reviews)) {
    return { waiting: 'Waiting: rule review evidence unavailable' };
  }
  const current = reviews.filter((review) => review?.commit_id === prView.headRefOid && review.state !== 'PENDING'
    && ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(review.author_association));
  if (current.some((review) => !review.user?.login || !review.user.node_id
    || !Number.isSafeInteger(review.id) || !Number.isFinite(Date.parse(review.submitted_at)))) {
    return { waiting: 'Waiting: incomplete reviewer identity or submission' };
  }
  const latest = new Map();
  const order = (a, b) => Date.parse(a.submitted_at) - Date.parse(b.submitted_at) || a.id - b.id;
  for (const review of current.sort(order)) {
    const login = review.user.login.toLowerCase();
    if (login === author.login.toLowerCase() || review.user.node_id === author.id) continue;
    if (review.user.type !== 'User' || review.user.node_id === hostedRuleReviewerId) continue;
    const tag = review.body?.trimEnd().split(/\r?\n/).at(-1);
    if (/^Rule review: (clean|blocked|loosened)$/.test(tag) || review.state === 'DISMISSED') {
      latest.set(review.user.node_id, { review, tag });
    }
  }
  let ready;
  for (const { review, tag } of latest.values()) {
    if (review.state === 'DISMISSED') continue;
    if (review.state === 'CHANGES_REQUESTED' || tag === 'Rule review: blocked') {
      return { waiting: `Waiting: rule review blocked by ${review.user.login}` };
    }
    if (!['APPROVED', 'COMMENTED'].includes(review.state)) continue;
    if (tag === 'Rule review: loosened') {
      const settled = review.node_id
        && reviewThreads.some((thread) => thread.comments?.nodes?.[0]?.pullRequestReview?.id === review.node_id);
      if (!settled) return { waiting: `Waiting: rule loosening flagged by ${review.user.login}` };
      ready ??= `Rule review: settled by ${review.user.login}`;
    } else if (tag === 'Rule review: clean') {
      ready ??= `${tag} by ${review.user.login}`;
    }
  }
  if (ready) return { ready };
  const hosted = author.id !== hostedRuleReviewerId
    && issueComments?.find((comment) => completedHostedReview(comment, prView.headRefOid));
  if (hosted) return { ready: `Rule review: completed by ${hosted.author.login}` };
  return { waiting: 'Waiting: independent rule review. Ask for a review of this head.' };
}

export function fetchBranchProtection(client, { owner, name, branch }) {
  const encodedBranch = encodeURIComponent(branch);
  let classicProtection = null;
  let classicUnavailable = false;
  try {
    classicProtection = client.json(['api', `repos/${owner}/${name}/branches/${encodedBranch}/protection`]);
  } catch (error) {
    classicUnavailable = !/Branch not protected.*HTTP 404|HTTP 404.*Branch not protected/i.test(error.message);
  }

  const rules = fetchBranchRules(client, { owner, name, branch });
  if (classicUnavailable || rules === null) return null;
  return mergeBranchProtection(classicProtection, rules ?? []);
}

export function fetchBranchRules(client, { owner, name, branch }) {
  const encodedBranch = encodeURIComponent(branch);
  try {
    return fetchRestPages(client, `repos/${owner}/${name}/rules/branches/${encodedBranch}`);
  } catch {
    return null;
  }
}

export function branchProtectionFromRules(rules) {
  const contexts = new Set();
  let requiredPullRequestReviews = null;
  let requiredConversationResolution = null;

  for (const rule of Array.isArray(rules) ? rules : []) {
    const parameters = rule.parameters ?? {};
    if (rule.type === 'required_status_checks') {
      for (const check of parameters.required_status_checks ?? []) {
        const context = check.context ?? check.name;
        if (context) contexts.add(context);
      }
      for (const context of parameters.contexts ?? []) {
        if (context) contexts.add(context);
      }
    }
    if (rule.type === 'pull_request') {
      if ((parameters.required_approving_review_count ?? 0) > 0
        || parameters.require_code_owner_review
        || parameters.require_last_push_approval
        || (parameters.required_reviewers ?? []).length > 0) {
        requiredPullRequestReviews = parameters;
      }
      if (parameters.required_review_thread_resolution) {
        requiredConversationResolution = { enabled: true };
      }
    }
  }

  return {
    required_status_checks: { contexts: [...contexts] },
    required_pull_request_reviews: requiredPullRequestReviews,
    required_conversation_resolution: requiredConversationResolution,
  };
}

export function mergeBranchProtection(classicProtection, rules) {
  const rulesProtection = branchProtectionFromRules(rules);
  const contexts = new Set([
    ...requiredCheckNames(classicProtection ?? { required_status_checks: { contexts: [] } }),
    ...requiredCheckNames(rulesProtection),
  ]);

  return {
    ...(classicProtection ?? {}),
    required_status_checks: { contexts: [...contexts] },
    required_pull_request_reviews: classicProtection?.required_pull_request_reviews
      ?? rulesProtection.required_pull_request_reviews,
    required_conversation_resolution: classicProtection?.required_conversation_resolution
      ?? rulesProtection.required_conversation_resolution,
  };
}

export function analyzeInbox(data, options = {}) {
  const ignoreChecks = normalizeIgnoreChecks(options.ignoreChecks ?? [defaultStatusContext]);
  const items = [];
  const prView = data.prView ?? {};

  for (const thread of data.reviewThreads ?? []) {
    if (thread.isResolved) continue;
    const firstComment = thread.comments?.nodes?.[0] ?? {};
    items.push(item({
      kind: 'review_thread',
      severity: 'blocking',
      agentActionable: true,
      id: thread.id,
      author: firstComment.author?.login ?? null,
      url: firstComment.url ?? prView.url,
      summary: summarize(firstComment.body || `Unresolved review thread${thread.isOutdated ? ' (outdated)' : ''}`),
    }));
  }

  if (prView.reviewDecision === 'CHANGES_REQUESTED') {
    const review = latestReviewWithState(prView.latestReviews, 'CHANGES_REQUESTED') ?? latestReviewWithState(data.reviews, 'CHANGES_REQUESTED');
    items.push(item({
      kind: 'review_decision',
      severity: 'blocking',
      agentActionable: true,
      id: review?.id ?? 'changes-requested',
      author: review?.user?.login ?? review?.author?.login ?? null,
      url: review?.html_url ?? review?.url ?? prView.url,
      summary: summarize(review?.body || 'Active requested-changes review'),
    }));
  } else if (prView.reviewDecision === 'REVIEW_REQUIRED') {
    items.push(item({
      kind: 'review_required',
      severity: 'waiting',
      agentActionable: false,
      id: 'review-required',
      url: prView.url,
      summary: 'Waiting on required human review',
    }));
  }

  if (prView.isDraft) {
    items.push(item({
      kind: 'draft',
      severity: 'waiting',
      agentActionable: false,
      id: 'draft-pr',
      url: prView.url,
      summary: 'Pull request is still a draft',
    }));
  }

  addMergeStateItem(items, prView);
  addCheckItems(items, prView, data.branchProtection, {
    ignoreChecks,
    requiredChecks: options.requiredChecks,
    allowPendingChecks: options.allowPendingChecks,
  });

  const rules = ruleReview({ ...data, prView });
  const ruleWaiting = !options.reportRuleReview && rules.waiting;
  if (ruleWaiting) items.push(item({
    kind: 'rule_review', severity: 'waiting', agentActionable: false, id: 'rule-review', summary: rules.waiting,
  }));

  const agentAttention = items.some((entry) => entry.agentActionable && entry.severity === 'blocking');
  const clean = items.length === 0;
  const inboxState = clean ? 'clean' : (agentAttention ? 'agent-attention' : 'waiting');
  const statusState = agentAttention ? 'failure' : (ruleWaiting ? 'pending' : 'success');
  const ruleReviewText = rules.waiting ?? rules.ready;
  const finishedRuleReview = data.ruleScope?.needed === true ? rules.ready : null;

  return {
    kind: 'pr-agent-inbox',
    repo: data.repo,
    pr: prView.number ?? data.pr,
    url: prView.url ?? null,
    title: prView.title ?? null,
    headRefOid: prView.headRefOid ?? null,
    headRefName: prView.headRefName ?? null,
    baseRefName: prView.baseRefName ?? null,
    baseRefOid: prView.baseRefOid ?? null,
    clean,
    agentAttention,
    inboxState,
    statusState,
    statusDescription: (agentAttention ? null : (ruleWaiting || finishedRuleReview || (clean && ruleReviewText)))
      || statusDescription({ clean, agentAttention, items }),
    ruleReview: options.reportRuleReview ? `Rule review (report only): ${ruleReviewText}` : ruleReviewText,
    items,
    checks: checkSummary(items),
    nativeProtection: nativeProtectionSummary(data.branchProtection),
  };
}

function addMergeStateItem(items, prView) {
  const state = prView.mergeStateStatus;
  if (!state || state === 'CLEAN') return;

  if (state === 'DIRTY') {
    items.push(item({
      kind: 'merge_state',
      severity: 'blocking',
      agentActionable: true,
      id: `merge-${state.toLowerCase()}`,
      url: prView.url,
      summary: `Merge state is ${state}`,
    }));
    return;
  }

  if (state === 'BEHIND' && !prView.isCrossRepository) {
    items.push(item({
      kind: 'merge_state',
      severity: 'blocking',
      agentActionable: true,
      id: 'merge-behind',
      url: prView.url,
      summary: 'Branch is behind the base branch',
    }));
    return;
  }

  if (state === 'UNSTABLE' || state === 'BLOCKED' || state === 'HAS_HOOKS') return;

  items.push(item({
    kind: 'merge_state',
    severity: 'waiting',
    agentActionable: false,
    id: `merge-${String(state).toLowerCase()}`,
    url: prView.url,
    summary: `Merge state is ${state}; refresh or GitHub mergeability may still be pending`,
  }));
}

function addCheckItems(items, prView, branchProtection, options) {
  const checks = Array.isArray(prView.statusCheckRollup) ? prView.statusCheckRollup : [];
  const protectedNames = requiredCheckNames(branchProtection);
  const configuredNames = new Set((options.requiredChecks ?? []).map(normalizeCheckName));
  const requiredNames = new Set([...(protectedNames ?? []), ...configuredNames]);
  const requiredKnown = protectedNames !== null;

  for (const check of checks) {
    const name = checkName(check);
    if (!name || shouldIgnoreCheck(check, options.ignoreChecks)) continue;
    if (requiredKnown && !checkMatchesRequired(check, requiredNames)) continue;

    const state = checkState(check);
    if (state === 'success' || state === 'skipped' || state === 'neutral') continue;
    if (state === 'pending' && options.allowPendingChecks) continue;

    const blocking = state !== 'pending';
    items.push(item({
      kind: 'required_check',
      severity: blocking ? 'blocking' : 'waiting',
      agentActionable: blocking,
      id: name,
      url: check.detailsUrl ?? check.targetUrl ?? check.url ?? prView.url,
      summary: `${requiredKnown ? 'Required' : 'Potentially required'} check ${name} is ${state}`,
    }));
  }
}

export function renderMarkdown(result) {
  const status = result.clean ? 'Clean' : (result.agentAttention ? 'Agent attention needed' : 'Waiting');
  const lines = [
    stickyMarker,
    '# PR Agent Inbox',
    '',
    `Status: ${status}`,
    `PR: #${result.pr}`,
  ];

  if (result.headRefOid) lines.push(`Head: ${result.headRefOid}`);
  lines.push(`Inbox state: ${displayInboxState(result)}`);
  lines.push(`Agent check state: ${result.statusState}`);
  if (result.ruleReview) lines.push(result.ruleReview);
  lines.push(`Agent attention: ${result.agentAttention ? 'yes' : 'no'}`);

  lines.push('', '## Items', '');
  if (!result.items.length) {
    lines.push('- None');
  } else {
    for (const entry of result.items) {
      const tag = entry.agentActionable ? 'agent' : 'waiting';
      const link = entry.url ? ` ([link](${entry.url}))` : '';
      lines.push(`- [${entry.severity}/${tag}] ${entry.summary}${link}`);
    }
  }

  lines.push('', '## Native GitHub Gates', '');
  lines.push(`- Required reviews: ${formatBoolean(result.nativeProtection.requiredReviews)}`);
  lines.push(`- Required conversation resolution: ${formatBoolean(result.nativeProtection.requiredConversationResolution)}`);
  if (result.nativeProtection.available === false) {
    lines.push('- Branch protection metadata unavailable to this token or branch.');
  }

  return `${lines.join('\n')}\n`;
}

export function renderSummary(result) {
  const status = displayInboxState(result);
  return `PR #${result.pr}: ${status} (agent-inbox-clean ${result.statusState})`;
}

export function publishStatus(client, result, options = {}) {
  if (!result.headRefOid) throw new Error('Cannot publish status without headRefOid');
  const context = options.statusContext ?? defaultStatusContext;
  const targetUrl = options.targetUrl ?? githubRunUrl() ?? result.url ?? undefined;
  const currentStatus = latestStatusForContext(client, result.repo, result.headRefOid, context);
  if (currentStatus?.state === result.statusState && currentStatus.description === result.statusDescription) {
    return { skipped: true };
  }
  const args = [
    'api',
    '-X',
    'POST',
    `repos/${result.repo}/statuses/${result.headRefOid}`,
    '-f',
    `state=${result.statusState}`,
    '-f',
    `context=${context}`,
    '-f',
    `description=${result.statusDescription}`,
  ];
  if (targetUrl) args.push('-f', `target_url=${targetUrl}`);
  client.json(args);
  return { skipped: false };
}

export function publishPendingStatus(client, result, options = {}) {
  if (!result.headRefOid) throw new Error('Cannot publish pending status without headRefOid');
  const context = options.statusContext ?? defaultStatusContext;
  const targetUrl = options.targetUrl ?? githubRunUrl() ?? result.url ?? undefined;
  const args = [
    'api',
    '-X',
    'POST',
    `repos/${result.repo}/statuses/${result.headRefOid}`,
    '-f',
    'state=pending',
    '-f',
    `context=${context}`,
    '-f',
    'description=Refreshing current PR agent inbox state',
  ];
  if (targetUrl) args.push('-f', `target_url=${targetUrl}`);
  client.json(args);
}

export function reconcileInbox(client, options, hooks = {}) {
  const maxStableReads = options.maxStableReads ?? 3;
  const readSnapshot = hooks.readSnapshot ?? (() => currentInboxSnapshot(client, options));
  const publishPending = hooks.publishPending ?? ((result) => publishPendingStatus(client, result, options));
  const publishFinal = hooks.publishSideEffects
    ?? ((result) => publishInboxSideEffects(client, result, options, hooks));
  let snapshot = readSnapshot();

  // The workflow has already proved route-time default branch name/OID equality after queue admission.
  // Publication is deliberately split into read and write phases: pending before comment label final status.
  // Every admitted route uses a bounded stable reread after per-PR queue admission.
  publishPending(snapshot.result);

  for (let attempt = 0; attempt < maxStableReads; attempt += 1) {
    const next = readSnapshot();
    if (sameInboxSnapshot(snapshot, next)) {
      const failures = publishFinal(next.result);
      return { result: next.result, publishFailures: failures };
    }

    snapshot = next;
    publishPending(snapshot.result);
  }

  throw new Error(`Inbox state did not stabilize after ${maxStableReads} rereads; durable status remains pending`);
}

function currentInboxSnapshot(client, options) {
  const data = fetchInboxData(client, options);
  if (data.prView?.state !== 'OPEN') throw new Error(`Pull request #${data.pr} is no longer open`);
  const result = analyzeInbox(data, options);
  return { result, fingerprint: inboxFingerprint(result) };
}

function sameInboxSnapshot(left, right) {
  return left.result.headRefOid === right.result.headRefOid && left.fingerprint === right.fingerprint;
}

function inboxFingerprint(result) {
  return JSON.stringify({
    headRefOid: result.headRefOid,
    baseRefOid: result.baseRefOid,
    baseRefName: result.baseRefName,
    clean: result.clean,
    agentAttention: result.agentAttention,
    inboxState: result.inboxState,
    statusState: result.statusState,
    ruleReview: result.ruleReview,
    items: result.items,
    nativeProtection: result.nativeProtection,
  });
}

export function updateStickyComment(client, result) {
  const comments = fetchRestPages(client, `repos/${result.repo}/issues/${result.pr}/comments`);
  const body = renderMarkdown(result);
  const existing = comments.filter(isStickyInboxComment).at(-1);
  if (existing) {
    client.json([
      'api',
      '-X',
      'PATCH',
      `repos/${result.repo}/issues/comments/${existing.id}`,
      '-f',
      `body=${body}`,
    ]);
  } else {
    client.json([
      'api',
      '-X',
      'POST',
      `repos/${result.repo}/issues/${result.pr}/comments`,
      '-f',
      `body=${body}`,
    ]);
  }
}

function isStickyInboxComment(comment) {
  const body = String(comment.body ?? '');
  return body.includes(stickyMarker)
    && body.includes('# PR Agent Inbox')
    && isTrustedInboxCommentAuthor(comment);
}

function isTrustedInboxCommentAuthor(comment) {
  const author = String(comment.user?.login ?? '');
  const association = String(comment.author_association ?? comment.authorAssociation ?? '').toUpperCase();
  return author === 'github-actions[bot]'
    || author === 'github-actions'
    || ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(association);
}

export function ensureLabel(client, repo, label = defaultAttentionLabel) {
  client.json([
    'api',
    '-X',
    'POST',
    `repos/${repo}/labels`,
    '-f',
    `name=${label}`,
    '-f',
    'color=d73a4a',
    '-f',
    'description=Agent-actionable PR inbox item',
  ], { allowError: true, defaultValue: '{}' });
}

export function syncAttentionLabel(client, result, label = defaultAttentionLabel) {
  if (result.agentAttention) {
    client.json([
      'api',
      '-X',
      'POST',
      `repos/${result.repo}/issues/${result.pr}/labels`,
      '-f',
      `labels[]=${label}`,
    ]);
  } else {
    client.text([
      'api',
      '-X',
      'DELETE',
      `repos/${result.repo}/issues/${result.pr}/labels/${encodeURIComponent(label)}`,
    ], { allowError: true, defaultValue: '' });
  }
}

export function publishInboxSideEffects(client, result, options, hooks = {}) {
  const onWarning = hooks.onWarning ?? ((message) => console.warn(message));
  const failures = [];

  const runStep = (name, enabled, action) => {
    if (!enabled) return;
    try {
      action();
    } catch (error) {
      const message = `${name} failed: ${error.message}`;
      failures.push({ name, message });
      onWarning(formatGitHubWarning(message));
    }
  };

  runStep('ensure attention label', options.ensureLabel, () => {
    ensureLabel(client, result.repo, options.attentionLabel);
  });
  runStep('update sticky inbox comment', options.updateComment, () => {
    updateStickyComment(client, result);
  });
  runStep('sync attention label', options.syncLabel, () => {
    syncAttentionLabel(client, result, options.attentionLabel);
  });
  runStep('publish inbox status', options.publishStatus, () => {
    publishStatus(client, result, options);
  });

  return failures;
}

export function writeGitHubOutputs(result) {
  if (!process.env.GITHUB_OUTPUT) return;
  appendFileSync(process.env.GITHUB_OUTPUT, [
    `clean=${result.clean ? 'true' : 'false'}`,
    `agent_attention=${result.agentAttention ? 'true' : 'false'}`,
    `inbox_state=${displayInboxState(result)}`,
    `status_state=${result.statusState}`,
    '',
  ].join('\n'));
}

export function shouldExitNonzero(result, options = {}, publishFailures = []) {
  if (publishFailures.some((failure) => failure.name === 'publish inbox status')) return true;
  if (options.assertClean && !result.clean) return true;
  if (options.assertNoAgentAttention && result.agentAttention) return true;
  return false;
}

function item({ kind, severity, agentActionable, id, author = null, url = null, summary }) {
  return { kind, severity, agentActionable, id, author, url, summary };
}

function latestReviewWithState(reviews = [], state) {
  return [...(reviews ?? [])].reverse().find((review) => review.state === state || review.state === state.replace('_', ''));
}

function requiredCheckNames(branchProtection) {
  if (!branchProtection) return null;
  const statusChecks = branchProtection.required_status_checks;
  if (!statusChecks) return new Set();
  const names = [
    ...(statusChecks.contexts ?? []),
    ...(statusChecks.checks ?? []).map((check) => check.context).filter(Boolean),
  ];
  return new Set(names.map(normalizeCheckName));
}

function checkName(check) {
  return check.name ?? check.context ?? check.workflowName ?? null;
}

function shouldIgnoreCheck(check, ignoreChecks) {
  const workflowName = check.workflowName ?? check.checkSuite?.workflowRun?.workflow?.name ?? null;
  const jobName = check.name ?? null;
  if (workflowName && jobName) {
    return ignoreChecks.has(normalizeCheckName(`${workflowName} / ${jobName}`));
  }

  // A commit status is intentionally scalar; a check run must supply both members of an exact workflow/job tuple.
  return Boolean(check.context && !workflowName && !jobName && ignoreChecks.has(normalizeCheckName(check.context)));
}

function checkMatchesRequired(check, requiredNames) {
  return checkNameCandidates(check).some((name) => requiredNames.has(name));
}

function checkNameCandidates(check) {
  const jobName = check.name ?? check.context ?? null;
  const workflowName = check.workflowName ?? check.checkSuite?.workflowRun?.workflow?.name ?? null;
  return [
    checkName(check),
    check.context,
    check.name,
    check.workflowName,
    workflowName && jobName ? `${workflowName} / ${jobName}` : null,
  ].filter(Boolean).map(normalizeCheckName);
}

function normalizeIgnoreChecks(values) {
  return new Set((values ?? []).map(normalizeCheckName));
}

function normalizeCheckName(value) {
  return String(value ?? '').trim().toLowerCase();
}

function checkState(check) {
  const raw = String(check.conclusion ?? check.state ?? check.status ?? '').toUpperCase();
  if (['SUCCESS', 'PASSED'].includes(raw)) return 'success';
  if (['SKIPPED'].includes(raw)) return 'skipped';
  if (['NEUTRAL'].includes(raw)) return 'neutral';
  if (['FAILURE', 'FAILED', 'ERROR', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE'].includes(raw)) {
    return raw.toLowerCase().replace(/_/g, '-');
  }
  if (['PENDING', 'QUEUED', 'REQUESTED', 'WAITING', 'IN_PROGRESS', 'EXPECTED'].includes(raw)) return 'pending';
  if (raw === 'COMPLETED') return check.conclusion ? checkState({ conclusion: check.conclusion }) : 'success';
  return raw ? raw.toLowerCase().replace(/_/g, '-') : 'pending';
}

function checkSummary(items) {
  return {
    failed: items.filter((entry) => entry.kind === 'required_check' && entry.severity === 'blocking').map((entry) => entry.id),
    pending: items.filter((entry) => entry.kind === 'required_check' && entry.severity === 'waiting').map((entry) => entry.id),
  };
}

function nativeProtectionSummary(branchProtection) {
  if (!branchProtection) {
    return {
      available: false,
      requiredReviews: null,
      requiredConversationResolution: null,
    };
  }

  return {
    available: true,
    requiredReviews: Boolean(branchProtection.required_pull_request_reviews),
    requiredConversationResolution: Boolean(branchProtection.required_conversation_resolution?.enabled),
  };
}

function latestStatusForContext(client, repo, ref, context) {
  const statuses = client.json(['api', `repos/${repo}/commits/${ref}/statuses`], {
    allowError: true,
    defaultValue: '[]',
  });
  if (!Array.isArray(statuses)) return null;
  const normalizedContext = normalizeCheckName(context);
  return statuses.find((status) => normalizeCheckName(status.context) === normalizedContext) ?? null;
}

function statusDescription({ clean, agentAttention, items }) {
  if (agentAttention) return `${items.filter((entry) => entry.agentActionable).length} agent-actionable item(s)`;
  if (clean) return 'PR agent inbox is clean';
  return 'No agent-actionable inbox items';
}

function displayInboxState(result) {
  return result.inboxState ?? (result.clean ? 'clean' : (result.agentAttention ? 'agent-attention' : 'waiting'));
}

function summarize(text, max = 120) {
  const singleLine = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!singleLine) return 'No summary available';
  if (singleLine.length <= max) return singleLine;
  return `${singleLine.slice(0, max - 3)}...`;
}

function formatBoolean(value) {
  if (value === null || value === undefined) return 'unknown';
  return value ? 'yes' : 'no';
}

function formatGitHubWarning(message) {
  if (process.env.GITHUB_ACTIONS !== 'true') return message;
  return `::warning::${String(message).replace(/\r?\n/g, ' ')}`;
}

function githubRunUrl() {
  const server = process.env.GITHUB_SERVER_URL;
  const repo = process.env.GITHUB_REPOSITORY;
  const runId = process.env.GITHUB_RUN_ID;
  if (!server || !repo || !runId) return null;
  return `${server}/${repo}/actions/runs/${runId}`;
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

  const client = new GhClient();
  if (options.resolveTargets) {
    try {
      console.log(JSON.stringify(resolveInboxTargets(client, options)));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
    return;
  }

  if (options.validateTarget) {
    try {
      if (!validateInboxTarget(client, options, options.validateTarget)) {
        throw new Error(`Pull request #${options.validateTarget} is no longer admitted by the queued event`);
      }
      console.log(JSON.stringify({ pr: options.validateTarget }));
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
    return;
  }

  let result;
  let publishFailures = [];
  try {
    if (options.reconcile) {
      ({ result, publishFailures } = reconcileInbox(client, options));
    } else {
      const data = fetchInboxData(client, options);
      result = analyzeInbox(data, options);
      publishFailures = publishInboxSideEffects(client, result, options);
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }

  writeGitHubOutputs(result);

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  } else if (options.format === 'markdown') {
    console.log(renderMarkdown(result));
  } else {
    console.log(renderSummary(result));
  }

  if (shouldExitNonzero(result, options, publishFailures)) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === currentScript) {
  main();
}
