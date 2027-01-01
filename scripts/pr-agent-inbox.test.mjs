import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  analyzeInbox,
  defaultAttentionLabel,
  ensureLabel,
  fetchBranchProtection,
  fetchInboxData,
  fetchIssueComments,
  fetchReviewThreads,
  parseArgs,
  publishInboxSideEffects,
  publishStatus,
  reconcileInbox,
  resolveInboxTargets,
  renderMarkdown,
  shouldExitNonzero,
  syncAttentionLabel,
  updateStickyComment,
  validateInboxTarget,
} from './pr-agent-inbox.mjs';

test('resolved review thread is clean', () => {
  const result = analyzeInbox(data({
    reviewThreads: [
      thread({ isResolved: true, body: 'resolved already' }),
    ],
  }));

  assert.equal(result.clean, true);
  assert.equal(result.agentAttention, false);
  assert.equal(result.statusState, 'success');
});

test('unresolved outdated review thread still blocks until resolved', () => {
  const result = analyzeInbox(data({
    reviewThreads: [
      thread({ isOutdated: true, body: 'please normalize this' }),
    ],
  }));

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, true);
  assert.equal(result.statusState, 'failure');
  assert.equal(result.items[0].kind, 'review_thread');
});

const ruleApproval = {
  id: 10, node_id: 'PRR_review', commit_id: 'abc123', user: { login: 'reviewer', node_id: 'U_reviewer', type: 'User' },
  submitted_at: '2026-06-01T11:00:00Z', state: 'COMMENTED', body: 'Rule review: clean', author_association: 'COLLABORATOR',
};

const hostedHead = 'a3f61af0f57807ed9b5b1573e635ebcdea85d682';
const hostedBotUser = { login: 'chatgpt-codex-connector[bot]', node_id: 'BOT_kgDOC98s_g', type: 'Bot' };
// GitHub issue comment header from PR #94.
const hostedBody = `<!-- codex-pull-request-review-summary -->
<!-- codex-review-state:v1 {"code_review":{"commit_sha":"a3f61af0f57807ed9b5b1573e635ebcdea85d682","has_any_findings":false,"has_unresolved_findings":false,"status":"completed"},"security_review":{"commit_sha":null,"has_any_findings":null,"has_unresolved_findings":null,"status":null}} -->
`;
const hostedComment = {
  author: { login: 'chatgpt-codex-connector', id: 'BOT_kgDOC98s_g' },
  editor: null,
  lastEditedAt: null,
  body: hostedBody,
};
const hostedWebhookComment = { user: hostedBotUser, body: hostedBody };

for (const [name, comment, state] of [
  ['completed exact-head review', hostedComment, 'success'],
  ['bot-edited exact-head review', { ...hostedComment, editor: { id: 'BOT_kgDOC98s_g' }, lastEditedAt: '2026-06-01T12:00:00Z' }, 'success'],
  ['resolved findings even if the summary still lists them', {
    ...hostedComment, body: hostedComment.body.replaceAll(':false', ':true'),
  }, 'success'],
  ['copied comment from the author', { ...hostedComment, author: { login: 'author', id: 'U_author' } }, 'pending'],
  ['summary edited by another user', { ...hostedComment, editor: { id: 'U_author' }, lastEditedAt: '2026-06-01T12:00:00Z' }, 'pending'],
  ['summary edited by deleted actor', { ...hostedComment, editor: null, lastEditedAt: '2026-06-01T12:00:00Z' }, 'pending'],
  ['summary missing editor metadata', { author: hostedComment.author, body: hostedComment.body }, 'pending'],
  ['unknown summary version', { ...hostedComment, body: hostedComment.body.replace(':v1 ', ':v2 ') }, 'pending'],
  ['stale head', { ...hostedComment, body: hostedComment.body.replace(hostedHead, '05f1968b2a71a904ea349aada7d5be0ff56be8a4') }, 'pending'],
  ['missing field', { ...hostedComment, body: hostedComment.body.replace(',"has_unresolved_findings":false', '') }, 'pending'],
  ['in-progress review', { ...hostedComment, body: hostedComment.body.replace('"completed"', '"in_progress"') }, 'pending'],
  ['invalid state JSON', { ...hostedComment, body: hostedComment.body.replace('"code_review"', 'code_review') }, 'pending'],
]) {
  test(`hosted rule review with ${name}`, () => {
    const result = analyzeInbox(data({
      prView: { headRefOid: hostedHead, author: { login: 'author', id: 'U_author' } },
      ruleScope: { needed: true }, issueComments: [comment],
    }));
    assert.equal(result.statusState, state);
    assert.match(result.ruleReview, state === 'success' ? /chatgpt-codex-connector/ : /ask for a review of this head/i);
  });
}

test('a failed required check takes priority over waiting for a rule review', () => {
  const result = analyzeInbox(data({
    ruleScope: { needed: true },
    prView: {
      author: { login: 'author', id: 'U_author' },
      statusCheckRollup: [{ name: 'CI', conclusion: 'FAILURE' }],
    },
  }), { requiredChecks: ['CI'] });
  assert.equal(result.statusState, 'failure');
  assert.match(result.ruleReview, /ask for a review of this head/i);
});

test('report-only rule review is visible without blocking the inbox', () => {
  const input = data({ ruleScope: { needed: true }, prView: { author: { login: 'author', id: 'U_author' } } });
  const options = parseArgs(['--report-rule-review']);
  const result = analyzeInbox(input, options);
  assert.equal(result.statusState, 'success');
  assert.equal(result.clean, true);
  assert.match(renderMarkdown(result), /report only.*ask for a review of this head/i);
  const lookupError = analyzeInbox({ ...input, ruleScope: { error: 'Rule lookup unavailable' } }, options);
  assert.equal(lookupError.statusState, 'success');
  assert.match(lookupError.ruleReview, /report only.*lookup unavailable/i);
  assert.equal(analyzeInbox({ ...input, reviewThreads: [thread()] }, options).statusState, 'failure');
});

test('an open loosening finding blocks until its thread is resolved', () => {
  const input = data({
    prView: { headRefOid: hostedHead, author: { login: 'author', id: 'U_author' } },
    ruleScope: { needed: true }, issueComments: [hostedComment],
    reviewThreads: [thread({ body: '[P1] Loosened rule check' })],
  });
  assert.equal(analyzeInbox(input).statusState, 'failure');
  assert.equal(analyzeInbox({
    ...input, reviewThreads: [thread({ isResolved: true, body: '[P1] Loosened rule check' })],
  }).statusState, 'success');
});

test('a human loosening review counts after its own finding is resolved', () => {
  const finding = thread({ isResolved: true, body: '[P1] Loosened rule check' });
  const firstComment = finding.comments.nodes[0];
  const input = data({
    prView: { author: { login: 'author', id: 'U_author' } },
    ruleScope: { needed: true }, reviews: [{ ...ruleApproval, body: 'Rule review: loosened' }],
    reviewThreads: [finding],
  });
  assert.equal(analyzeInbox(input).statusState, 'pending');
  firstComment.pullRequestReview = { id: 'PRR_other' };
  assert.equal(analyzeInbox(input).statusState, 'pending');
  firstComment.pullRequestReview = { id: ruleApproval.node_id };
  assert.equal(analyzeInbox(input).statusState, 'success');
  finding.isResolved = false;
  assert.equal(analyzeInbox(input).statusState, 'failure');
});

test('an unsettled human loosening review waits even when another reviewer or hosted review said clean', () => {
  const hostedAndLoosened = analyzeInbox(data({
    prView: { headRefOid: hostedHead, author: { login: 'author', id: 'U_author' } },
    ruleScope: { needed: true }, issueComments: [hostedComment],
    reviews: [{ ...ruleApproval, commit_id: hostedHead, body: 'Rule review: loosened' }],
    reviewThreads: [thread({ isResolved: true, body: '[P1] Loosened rule check' })],
  }));
  assert.equal(hostedAndLoosened.statusState, 'pending');
  assert.match(hostedAndLoosened.ruleReview, /loosening flagged by reviewer/i);

  const cleanAndLoosened = analyzeInbox(data({
    prView: { author: { login: 'author', id: 'U_author' } },
    ruleScope: { needed: true },
    reviews: [
      ruleApproval,
      {
        ...ruleApproval, id: 11, node_id: 'PRR_second',
        user: { login: 'second-reviewer', node_id: 'U_second', type: 'User' },
        body: 'Rule review: loosened',
      },
    ],
  }));
  assert.equal(cleanAndLoosened.statusState, 'pending');
  assert.match(cleanAndLoosened.ruleReview, /loosening flagged by second-reviewer/i);
});

test('fetchInboxData fails the run when review thread or review fetches fail', () => {
  const basePrView = {
    number: 60, author: { login: 'author', id: 'U_author' },
    baseRefName: 'main', baseRefOid: 'a'.repeat(40), headRefOid: 'b'.repeat(40),
  };
  assert.throws(() => fetchInboxData({
    json(args) {
      if (args[0] === 'pr' && args[1] === 'view') return basePrView;
      if (args.includes('graphql')) throw new Error('GraphQL 502');
      return [];
    },
  }, { repo: 'owner/repo', pr: 60 }), /GraphQL 502/);

  assert.throws(() => fetchInboxData({
    json(args) {
      if (args[0] === 'pr' && args[1] === 'view') return basePrView;
      if (args.includes('graphql')) {
        return { data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] } } } } };
      }
      if (args.some((arg) => String(arg).includes('/pulls/60/reviews'))) throw new Error('REST 502');
      return [];
    },
  }, { repo: 'owner/repo', pr: 60 }), /REST 502/);
});

test('hosted summary edited by a non-bot editor is rejected and edited wakeups require the bot as sender', () => {
  const editedByAuthor = analyzeInbox(data({
    prView: { headRefOid: hostedHead, author: { login: 'author', id: 'U_author' } },
    ruleScope: { needed: true },
    issueComments: [{
      author: { login: 'chatgpt-codex-connector', id: 'BOT_kgDOC98s_g' },
      editor: { id: 'U_author' },
      body: hostedComment.body,
    }],
  }));
  assert.equal(editedByAuthor.statusState, 'pending');
  assert.match(editedByAuthor.ruleReview, /ask for a review of this head/i);

  const client = {
    json() { return { number: 72, state: 'OPEN' }; },
    text() { return 'admin'; },
  };
  const spoofedEdit = {
    repo: 'owner/repo',
    eventName: 'issue_comment',
    eventPath: 'unused-with-eventPayload',
    eventPayload: {
      action: 'edited',
      issue: { number: 72, pull_request: {} },
      comment: hostedWebhookComment,
      sender: { login: 'author', node_id: 'U_author' },
    },
  };
  assert.deepEqual(resolveInboxTargets(client, spoofedEdit), []);
  assert.equal(validateInboxTarget(client, spoofedEdit, 72), false);

  const fetched = fetchIssueComments(fakeClient({
    responses: {
      graphql: {
        data: {
          repository: {
            pullRequest: {
              comments: {
                pageInfo: { hasNextPage: false, endCursor: null },
                nodes: [hostedComment],
              },
            },
          },
        },
      },
    },
  }), { owner: 'owner', name: 'repo', pr: 1 });
  assert.deepEqual(fetched, [hostedComment]);
});

test('status description names the reviewer whenever a needed rule review finished even while waiting on other gates', () => {
  const hostedWaiting = analyzeInbox(data({
    prView: {
      headRefOid: hostedHead,
      author: { login: 'author', id: 'U_author' },
      reviewDecision: 'REVIEW_REQUIRED',
    },
    ruleScope: { needed: true },
    issueComments: [hostedComment],
  }));
  assert.equal(hostedWaiting.statusState, 'success');
  assert.match(hostedWaiting.statusDescription, /chatgpt-codex-connector/);

  const humanWaiting = analyzeInbox(data({
    prView: {
      author: { login: 'author', id: 'U_author' },
      reviewDecision: 'REVIEW_REQUIRED',
    },
    ruleScope: { needed: true },
    reviews: [ruleApproval],
  }));
  assert.equal(humanWaiting.statusState, 'success');
  assert.match(humanWaiting.statusDescription, /reviewer/);
});

for (const [name, input, state, reason] of [
  ['no review', {}, 'pending', /ask for a review of this head/i],
  ['review of an old head', { reviews: [{ ...ruleApproval, commit_id: 'old' }] }, 'pending', /ask for a review of this head/i],
  ['open thread', { reviews: [ruleApproval], reviewThreads: [thread()] }, 'failure', /open review thread/],
  ['author’s own claim', { reviews: [{ ...ruleApproval, user: { ...ruleApproval.user, login: 'author', node_id: 'U_author' } }] }, 'pending', /independent rule review/],
  ['author renamed their login', { reviews: [{ ...ruleApproval, user: { ...ruleApproval.user, login: 'old-author', node_id: 'U_author' } }] }, 'pending', /independent rule review/],
  ['missing author node ID', { reviews: [ruleApproval], prView: { author: { login: 'author' } } }, 'pending', /evidence unavailable/],
  ['missing reviewer node ID', { reviews: [{ ...ruleApproval, user: { login: 'reviewer' } }] }, 'pending', /incomplete reviewer identity/],
  ['clean', { reviews: [ruleApproval] }, 'success', /reviewer/],
  ['unaffiliated review', { reviews: [{ ...ruleApproval, author_association: 'NONE' }] }, 'pending', /independent rule review/],
  ['hosted reviewer cannot use the human tag', { reviews: [{ ...ruleApproval,
    user: hostedBotUser }] }, 'pending', /ask for a review of this head/i],
  ['nothing to check', { ruleScope: { needed: false } }, 'success', /no rules need review/i],
  ['reviewer results out of order', { reviews: [{ ...ruleApproval, id: 11,
    submitted_at: '2026-06-01T12:00:00Z', body: 'Rule review: blocked' }, ruleApproval] }, 'pending', /blocked/],
  ['reviewer submits an old-head review later', { reviews: [ruleApproval, { ...ruleApproval, id: 11,
    submitted_at: '2026-06-01T12:00:00Z', commit_id: 'old', body: 'Rule review: blocked' }] }, 'success', /reviewer/],
  ['unqualified approval', { reviews: [{ ...ruleApproval, state: 'APPROVED', body: '' }] }, 'pending', /independent rule review/],
  ['unqualified approval after a blocker', { reviews: [ruleApproval, {
    ...ruleApproval, id: 11, user: { ...ruleApproval.user, login: 'second-reviewer', node_id: 'U_second' }, body: 'Rule review: blocked',
  }, {
    ...ruleApproval, id: 12, user: { ...ruleApproval.user, login: 'second-reviewer', node_id: 'U_second' }, state: 'APPROVED', body: '',
  }] }, 'pending', /blocked/],
  ['unavailable lookup', { reviews: [ruleApproval], ruleScope: { error: 'Rule lookup unavailable' } }, 'pending', /lookup unavailable/],
  ['legacy owner tag cannot clear a loosening finding', { reviewThreads: [thread()], reviews: [{ ...ruleApproval, body: 'Rule review: loosened' }, {
    ...ruleApproval, id: 11, submitted_at: '2026-06-01T12:00:00Z', user: { ...ruleApproval.user, login: 'owner', node_id: 'U_owner' },
    author_association: 'OWNER', body: 'Rule review: owner approved',
  }] }, 'failure', /open review thread/],
]) {
  test(`rule status with ${name}`, () => {
    const result = analyzeInbox(data({
      prView: { author: { login: 'author', id: 'U_author' } }, ruleScope: { needed: true }, ...input,
    }));
    assert.equal(result.statusState, state);
    assert.match(result.ruleReview, reason);
  });
}

test('fetchReviewThreads unwraps gh GraphQL data responses', () => {
  const rows = fetchReviewThreads(fakeClient({
    responses: {
      graphql: {
        data: {
          repository: {
            pullRequest: {
              reviewThreads: {
                pageInfo: { hasNextPage: false, endCursor: null },
                nodes: [thread({ body: 'live thread' })],
              },
            },
          },
        },
      },
    },
  }), { owner: 'owner', name: 'repo', pr: 1 });

  assert.equal(rows.length, 1);
  assert.equal(rows[0].comments.nodes[0].body, 'live thread');
});

test('body-only requested changes block without inline threads', () => {
  const result = analyzeInbox(data({
    prView: {
      reviewDecision: 'CHANGES_REQUESTED',
      latestReviews: [
        { id: 'review-1', state: 'CHANGES_REQUESTED', body: 'Please fix the release note.', author: { login: 'reviewer' }, url: 'https://example/review' },
      ],
    },
    reviews: [
      { id: 1, state: 'CHANGES_REQUESTED', body: 'Please fix the release note.', user: { login: 'reviewer' }, html_url: 'https://example/review' },
    ],
  }));

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, true);
  assert.equal(result.items[0].kind, 'review_decision');
  assert.match(result.items[0].summary, /release note/);
});

test('requested-changes summary prefers active latest review over stale REST history', () => {
  const result = analyzeInbox(data({
    prView: {
      reviewDecision: 'CHANGES_REQUESTED',
      latestReviews: [
        { id: 'active-review', state: 'CHANGES_REQUESTED', body: 'Active blocker.', author: { login: 'reviewer-a' }, url: 'https://example/active' },
      ],
    },
    reviews: [
      { id: 1, state: 'CHANGES_REQUESTED', body: 'Stale blocker.', user: { login: 'reviewer-b' }, html_url: 'https://example/stale' },
      { id: 2, state: 'APPROVED', body: 'Approved now.', user: { login: 'reviewer-b' }, html_url: 'https://example/approve' },
    ],
  }));

  assert.match(result.items[0].summary, /Active blocker/);
  assert.equal(result.items[0].url, 'https://example/active');
});


test('review required is waiting, not agent attention, and not clean', () => {
  const result = analyzeInbox(data({
    prView: {
      reviewDecision: 'REVIEW_REQUIRED',
    },
  }));

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, false);
  assert.equal(result.inboxState, 'waiting');
  assert.equal(result.statusState, 'success');
  assert.equal(result.statusDescription, 'No agent-actionable inbox items');
  assert.equal(result.items[0].kind, 'review_required');
});

test('dirty merge state is agent-actionable', () => {
  const result = analyzeInbox(data({
    prView: {
      mergeStateStatus: 'DIRTY',
    },
  }));

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, true);
  assert.equal(result.items[0].kind, 'merge_state');
});

test('same-repo behind branch is agent-actionable merge-readiness work', () => {
  const result = analyzeInbox(data({
    prView: {
      mergeStateStatus: 'BEHIND',
      isCrossRepository: false,
    },
  }));

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, true);
  assert.equal(result.statusState, 'failure');
  assert.equal(result.items[0].id, 'merge-behind');
});

test('unknown merge state is waiting and not clean', () => {
  const result = analyzeInbox(data({
    prView: {
      mergeStateStatus: 'UNKNOWN',
    },
  }));

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, false);
  assert.equal(result.inboxState, 'waiting');
  assert.equal(result.statusState, 'success');
});

test('unstable merge state does not block when only optional checks are failing', () => {
  const result = analyzeInbox(data({
    prView: {
      mergeStateStatus: 'UNSTABLE',
      statusCheckRollup: [
        { name: 'Optional experiment', conclusion: 'FAILURE' },
      ],
    },
    branchProtection: {
      required_status_checks: { contexts: [] },
    },
  }));

  assert.equal(result.clean, true);
  assert.equal(result.agentAttention, false);
});

test('blocked merge state does not self-deadlock on ignored inbox status', () => {
  const result = analyzeInbox(data({
    prView: {
      mergeStateStatus: 'BLOCKED',
      statusCheckRollup: [
        { name: 'agent-inbox-clean', state: 'PENDING' },
      ],
    },
    branchProtection: {
      required_status_checks: { contexts: ['agent-inbox-clean'] },
    },
  }), {
    ignoreChecks: ['agent-inbox-clean'],
    allowPendingChecks: true,
  });

  assert.equal(result.clean, true);
  assert.equal(result.statusState, 'success');
});

test('has-hooks merge state is mergeable and does not block by itself', () => {
  const result = analyzeInbox(data({
    prView: {
      mergeStateStatus: 'HAS_HOOKS',
      statusCheckRollup: [],
    },
  }));

  assert.equal(result.clean, true);
  assert.equal(result.agentAttention, false);
  assert.equal(result.statusState, 'success');
});

test('failed required check blocks and inbox check is ignored', () => {
  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { name: 'Template Fitness', conclusion: 'FAILURE', detailsUrl: 'https://example/check' },
        { context: 'agent-inbox-clean', state: 'FAILURE' },
      ],
    },
    branchProtection: {
      required_status_checks: {
        contexts: ['Template Fitness', 'agent-inbox-clean'],
      },
    },
  }));

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, true);
  assert.deepEqual(result.checks.failed, ['Template Fitness']);
});

test('required workflow slash job contexts match split check rollup names', () => {
  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { workflowName: 'Template Fitness', name: 'template-fitness', conclusion: 'FAILURE' },
      ],
    },
    branchProtection: {
      required_status_checks: {
        contexts: ['Template Fitness / template-fitness'],
      },
    },
  }));

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, true);
  assert.deepEqual(result.checks.failed, ['template-fitness']);
});

test('fallback required-check scan treats non-inbox failures as required', () => {
  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { name: 'Template Fitness', conclusion: 'FAILURE' },
        { workflowName: 'PR Agent Inbox', name: 'Agent inbox', conclusion: 'FAILURE' },
      ],
    },
    branchProtection: null,
  }), {
    ignoreChecks: ['agent-inbox-clean', 'PR Agent Inbox / Agent inbox'],
  });

  assert.equal(result.clean, false);
  assert.deepEqual(result.checks.failed, ['Template Fitness']);
});

test('fallback check scan ignores only exact inbox workflow/job tuples', () => {
  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { workflowName: 'PR Agent Inbox', name: 'resolve-targets', conclusion: 'ACTION_REQUIRED' },
        { workflowName: 'PR Agent Inbox', name: 'agent-inbox', conclusion: 'FAILURE' },
        { workflowName: 'PR Agent Inbox Signal', name: 'signal', conclusion: 'CANCELLED' },
        { workflowName: 'Different Workflow', name: 'agent-inbox', conclusion: 'FAILURE' },
        { workflowName: 'PR Agent Inbox', name: 'different-job', conclusion: 'TIMED_OUT' },
      ],
    },
    branchProtection: null,
  }), {
    ignoreChecks: [
      'agent-inbox-clean',
      'PR Agent Inbox / resolve-targets',
      'PR Agent Inbox / agent-inbox',
      'PR Agent Inbox Signal / signal',
    ],
  });

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, true);
  assert.deepEqual(result.checks.failed, ['agent-inbox', 'different-job']);
});

test('ignored inbox check identity requires both workflow and job names', () => {
  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { workflowName: 'PR Agent Inbox', conclusion: 'FAILURE' },
        { name: 'agent-inbox', conclusion: 'FAILURE' },
        { workflowName: 'PR Agent Inbox Signal', conclusion: 'FAILURE' },
        { name: 'signal', conclusion: 'FAILURE' },
      ],
    },
    branchProtection: null,
  }), {
    ignoreChecks: [
      'agent-inbox-clean',
      'PR Agent Inbox / agent-inbox',
      'PR Agent Inbox Signal / signal',
    ],
  });

  assert.equal(result.clean, false);
  assert.equal(result.agentAttention, true);
  assert.deepEqual(result.checks.failed, ['PR Agent Inbox', 'agent-inbox', 'PR Agent Inbox Signal', 'signal']);
});

test('unprotected branch metadata treats optional failed checks as optional', () => {
  const branchProtection = fetchBranchProtection({
    json(args) {
      if (args.at(-1).includes('/rules/branches/')) return [];
      throw new Error('gh api repos/o/r/branches/feature/protection failed: gh: Branch not protected (HTTP 404)');
    },
  }, { owner: 'o', name: 'r', branch: 'feature' });

  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { name: 'Optional experiment', conclusion: 'FAILURE' },
      ],
    },
    branchProtection,
  }));

  assert.equal(result.clean, true);
  assert.equal(result.nativeProtection.available, true);
});

test('ruleset-only branch metadata is honored after classic protection 404', () => {
  const branchProtection = fetchBranchProtection({
    json(args) {
      if (args.at(-1).includes('/rules/branches/')) {
        return [
          {
            type: 'pull_request',
            parameters: {
              required_approving_review_count: 1,
              required_review_thread_resolution: true,
            },
          },
          {
            type: 'required_status_checks',
            parameters: {
              required_status_checks: [{ context: 'Template Fitness' }],
            },
          },
        ];
      }
      throw new Error('gh api repos/o/r/branches/main/protection failed: gh: Branch not protected (HTTP 404)');
    },
  }, { owner: 'o', name: 'r', branch: 'main' });

  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { name: 'Template Fitness', conclusion: 'FAILURE' },
        { name: 'Optional experiment', conclusion: 'FAILURE' },
      ],
    },
    branchProtection,
  }));

  assert.equal(result.nativeProtection.requiredReviews, true);
  assert.equal(result.nativeProtection.requiredConversationResolution, true);
  assert.equal(result.clean, false);
  assert.deepEqual(result.checks.failed, ['Template Fitness']);
});

test('classic branch protection is merged with ruleset-only required checks', () => {
  const branchProtection = fetchBranchProtection({
    json(args) {
      const path = args.at(-1);
      if (path.includes('/protection')) {
        return {
          required_status_checks: { contexts: [] },
          required_pull_request_reviews: { required_approving_review_count: 1 },
        };
      }
      if (path.includes('/rules/branches/')) {
        return [
          {
            type: 'required_status_checks',
            parameters: {
              required_status_checks: [{ context: 'Template Fitness' }],
            },
          },
          {
            type: 'pull_request',
            parameters: {
              required_review_thread_resolution: true,
            },
          },
        ];
      }
      return [];
    },
  }, { owner: 'o', name: 'r', branch: 'main' });

  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { name: 'Template Fitness', conclusion: 'FAILURE' },
      ],
    },
    branchProtection,
  }));

  assert.equal(result.nativeProtection.requiredReviews, true);
  assert.equal(result.nativeProtection.requiredConversationResolution, true);
  assert.equal(result.clean, false);
  assert.deepEqual(result.checks.failed, ['Template Fitness']);
});

test('ruleset branch metadata is paginated before required checks are trusted', () => {
  const firstPage = Array.from({ length: 100 }, (_, index) => ({
    type: 'deletion',
    parameters: { index },
  }));
  const branchProtection = fetchBranchProtection({
    json(args) {
      const path = args.at(-1);
      if (path.includes('/protection')) {
        throw new Error('gh api repos/o/r/branches/main/protection failed: gh: Branch not protected (HTTP 404)');
      }
      const page = Number(new URL(`https://example.test/${path}`).searchParams.get('page'));
      if (page === 1) return firstPage;
      if (page === 2) {
        return [
          {
            type: 'required_status_checks',
            parameters: {
              required_status_checks: [{ context: 'Template Fitness' }],
            },
          },
        ];
      }
      return [];
    },
  }, { owner: 'o', name: 'r', branch: 'main' });

  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { name: 'Template Fitness', conclusion: 'FAILURE' },
      ],
    },
    branchProtection,
  }));

  assert.equal(result.clean, false);
  assert.deepEqual(result.checks.failed, ['Template Fitness']);
});

test('unavailable branch protection metadata keeps fail-closed check fallback', () => {
  const branchProtection = fetchBranchProtection({
    json() {
      throw new Error('gh api repos/o/r/branches/main/protection failed: gh: Resource not accessible by integration (HTTP 403)');
    },
  }, { owner: 'o', name: 'r', branch: 'main' });

  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { name: 'Optional maybe required', conclusion: 'FAILURE' },
      ],
    },
    branchProtection,
  }));

  assert.equal(branchProtection, null);
  assert.equal(result.clean, false);
  assert.deepEqual(result.checks.failed, ['Optional maybe required']);
});

test('unavailable ruleset metadata keeps fail-closed check fallback', () => {
  const branchProtection = fetchBranchProtection({
    json(args) {
      const path = args.at(-1);
      if (path.includes('/protection')) {
        return { required_status_checks: { contexts: [] } };
      }
      throw new Error('gh api repos/o/r/rules/branches/main failed: gh: Resource not accessible by integration (HTTP 403)');
    },
  }, { owner: 'o', name: 'r', branch: 'main' });

  const result = analyzeInbox(data({
    prView: {
      statusCheckRollup: [
        { name: 'Optional maybe required', conclusion: 'FAILURE' },
      ],
    },
    branchProtection,
  }));

  assert.equal(branchProtection, null);
  assert.equal(result.clean, false);
  assert.deepEqual(result.checks.failed, ['Optional maybe required']);
});

test('pending checks block locally unless allow-pending-checks is set', () => {
  const blocked = analyzeInbox(data({
    prView: {
      statusCheckRollup: [{ name: 'Template Fitness', status: 'IN_PROGRESS' }],
    },
    branchProtection: {
      required_status_checks: { contexts: ['Template Fitness'] },
    },
  }));

  const allowed = analyzeInbox(data({
    prView: {
      statusCheckRollup: [{ name: 'Template Fitness', status: 'IN_PROGRESS' }],
    },
    branchProtection: {
      required_status_checks: { contexts: ['Template Fitness'] },
    },
  }), { allowPendingChecks: true });

  assert.equal(blocked.clean, false);
  assert.equal(blocked.inboxState, 'waiting');
  assert.equal(blocked.statusState, 'success');
  assert.equal(allowed.clean, true);
});

test('branch protection metadata records native review gates', () => {
  const result = analyzeInbox(data({
    branchProtection: {
      required_pull_request_reviews: { required_approving_review_count: 1 },
      required_conversation_resolution: { enabled: true },
    },
  }));

  assert.equal(result.nativeProtection.requiredReviews, true);
  assert.equal(result.nativeProtection.requiredConversationResolution, true);
});

test('markdown includes sticky marker and stable sections', () => {
  const markdown = renderMarkdown(analyzeInbox(data({
    reviewThreads: [thread({ body: 'Fix this thing' })],
  })));

  assert.match(markdown, /<!-- agent-inbox:v1 -->/);
  assert.match(markdown, /# PR Agent Inbox/);
  assert.match(markdown, /Fix this thing/);
});

test('waiting markdown distinguishes inbox state from agent check state', () => {
  const markdown = renderMarkdown(analyzeInbox(data({
    prView: {
      reviewDecision: 'REVIEW_REQUIRED',
    },
  })));

  assert.match(markdown, /Status: Waiting/);
  assert.match(markdown, /Inbox state: waiting/);
  assert.match(markdown, /Agent check state: success/);
  assert.match(markdown, /Agent attention: no/);
});

test('assert-clean is parsed as normalized clean assertion', () => {
  const options = parseArgs(['--pr', '60', '--assert-clean', '--allow-pending-checks']);
  assert.equal(options.pr, 60);
  assert.equal(options.assertClean, true);
  assert.equal(options.allowPendingChecks, true);
});

test('assert-no-agent-attention is parsed as actionable-only assertion', () => {
  const options = parseArgs(['--pr', '60', '--refresh', '--assert-no-agent-attention']);
  assert.equal(options.pr, 60);
  assert.equal(options.refresh, true);
  assert.equal(options.assertNoAgentAttention, true);
});

test('assert-clean and assert-no-agent-attention cannot be combined', () => {
  assert.throws(() => parseArgs(['--pr', '60', '--assert-clean', '--assert-no-agent-attention']), {
    message: '--assert-clean and --assert-no-agent-attention are mutually exclusive',
  });
});

test('validate-target is parsed as a distinct single-target mode', () => {
  const options = parseArgs(['--repo', 'owner/repo', '--validate-target', '60']);
  assert.equal(options.validateTarget, 60);
  assert.equal(options.pr, null);
  assert.equal(options.resolveTargets, false);
  assert.throws(() => parseArgs(['--resolve-targets', '--validate-target', '60']), {
    message: '--resolve-targets and --validate-target are mutually exclusive',
  });
});

test('reconciliation publishes pending before mutable outputs and converges on the newest state', () => {
  const events = [];
  const snapshots = [
    snapshot('old', 'clean'),
    snapshot('new', 'agent-attention'),
    snapshot('new', 'agent-attention'),
  ];

  const outcome = reconcileInbox({}, { maxStableReads: 3 }, {
    readSnapshot: () => snapshots.shift(),
    publishPending: (result) => events.push(`pending:${result.inboxState}`),
    publishSideEffects: (result) => {
      events.push(`final:${result.inboxState}`);
      return [];
    },
  });

  assert.equal(outcome.result.inboxState, 'agent-attention');
  assert.deepEqual(events, ['pending:clean', 'pending:agent-attention', 'final:agent-attention']);
});

test('reconciliation fails closed without final publication when state does not stabilize', () => {
  const events = [];
  let revision = 0;

  assert.throws(() => reconcileInbox({}, { maxStableReads: 3 }, {
    readSnapshot: () => snapshot(`revision-${revision++}`, 'waiting'),
    publishPending: () => events.push('pending'),
    publishSideEffects: () => {
      events.push('final');
      return [];
    },
  }), /did not stabilize/);

  assert.deepEqual(events, ['pending', 'pending', 'pending', 'pending']);
});

test('workflow_run signal admission binds live workflow ID path state and retains a draft PR', () => {
  const client = {
    json(args) {
      const endpoint = args.find((arg) => String(arg).startsWith('repos/owner/repo/actions/workflows/'));
      if (endpoint) return { id: 41, path: '.github/workflows/pr-agent-inbox-signal.yml', state: 'active' };
      if (args[0] === 'pr' && args[1] === 'view') return { number: 72, state: 'OPEN', isDraft: true };
      throw new Error(`unexpected call: ${args.join(' ')}`);
    },
  };
  const options = {
    repo: 'owner/repo',
    eventName: 'workflow_run',
    eventPath: 'unused-with-eventPayload',
    eventPayload: {
      workflow_run: {
        name: 'PR Agent Inbox Signal',
        workflow_id: 41,
        path: '.github/workflows/pr-agent-inbox-signal.yml',
        state: 'completed',
        conclusion: 'success',
        event: 'pull_request_review',
        display_title: 'PR Agent Inbox Signal #72',
      },
    },
  };

  assert.deepEqual(resolveInboxTargets(client, options), [{ pr: 72 }]);
});

test('queued manual sweep validates only its current draft target without relisting open PRs', () => {
  const calls = [];
  const client = {
    json(args) {
      calls.push(args);
      if (args[0] === 'pr' && args[1] === 'view') return { number: 72, state: 'OPEN', isDraft: true };
      throw new Error(`unexpected call: ${args.join(' ')}`);
    },
  };

  assert.equal(validateInboxTarget(client, {
    repo: 'owner/repo',
    eventName: 'workflow_dispatch',
    eventPath: 'unused-with-eventPayload',
    eventPayload: { inputs: {} },
  }, 72), true);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 3), ['pr', 'view', '72']);
  assert.equal(calls.some((args) => args[0] === 'pr' && args[1] === 'list'), false);
});

test('issue comment admission defaults to no permission when collaborator lookup fails', () => {
  const client = {
    json(args) {
      throw new Error(`unexpected JSON call: ${args.join(' ')}`);
    },
    text(args, options) {
      assert.match(args.join(' '), /collaborators\/outside-user\/permission/);
      assert.equal(options.allowError, true);
      assert.equal(options.defaultValue, 'none');
      return options.defaultValue;
    },
  };

  assert.deepEqual(resolveInboxTargets(client, {
    repo: 'owner/repo',
    eventName: 'issue_comment',
    eventPath: 'unused-with-eventPayload',
    eventPayload: {
      action: 'created',
      issue: { number: 72, pull_request: {} },
      comment: { body: '/agent-inbox refresh', user: { login: 'outside-user' } },
    },
  }), []);
});

for (const [action, comment, sender, admitted] of [
  ['created', hostedWebhookComment, hostedBotUser, true],
  ['edited', hostedWebhookComment, hostedBotUser, true],
  ['edited', hostedWebhookComment, { login: 'author', node_id: 'U_author' }, false],
  ['edited', hostedWebhookComment, undefined, false],
  ['edited', { ...hostedWebhookComment, user: { login: 'author', node_id: 'U_author' } }, hostedBotUser, false],
  ['edited', { body: '/agent-inbox refresh', user: { login: 'author' } }, { login: 'author', node_id: 'U_author' }, false],
]) {
  test(`issue comment ${action} from ${comment.user.login} (sender ${sender?.login ?? 'none'}) with ${admitted ? 'valid' : 'invalid'} wakeup`, () => {
    const client = {
      json() { return { number: 72, state: 'OPEN' }; },
      text() { return 'admin'; },
    };
    const options = {
      repo: 'owner/repo',
      eventName: 'issue_comment',
      eventPath: 'unused-with-eventPayload',
      eventPayload: { action, issue: { number: 72, pull_request: {} }, comment, sender },
    };
    assert.deepEqual(resolveInboxTargets(client, options), admitted ? [{ pr: 72 }] : []);
    assert.equal(validateInboxTarget(client, options, 72), admitted);
  });
}

test('workflow_run admission rejects a signal whose payload workflow ID is not canonical', () => {
  const client = {
    json(args) {
      if (args.some((arg) => String(arg).startsWith('repos/owner/repo/actions/workflows/'))) {
        return { id: 41, path: '.github/workflows/pr-agent-inbox-signal.yml', state: 'active' };
      }
      throw new Error(`unexpected call: ${args.join(' ')}`);
    },
  };

  assert.deepEqual(resolveInboxTargets(client, {
    repo: 'owner/repo',
    eventName: 'workflow_run',
    eventPath: 'unused-with-eventPayload',
    eventPayload: {
      workflow_run: {
        name: 'PR Agent Inbox Signal',
        workflow_id: 99,
        path: '.github/workflows/pr-agent-inbox-signal.yml',
        conclusion: 'success',
        event: 'pull_request_review_comment',
        display_title: 'PR Agent Inbox Signal #72',
      },
    },
  }), []);
});

test('Template Fitness completion wakes the publisher even when the producer failed', () => {
  const client = {
    json(args) {
      if (args.some((arg) => String(arg).startsWith('repos/owner/repo/actions/workflows/'))) {
        return { id: 280258753, path: '.github/workflows/template-fitness.yml', state: 'active' };
      }
      if (args[0] === 'pr' && args[1] === 'view') return { number: 73, state: 'OPEN', isDraft: false };
      throw new Error(`unexpected call: ${args.join(' ')}`);
    },
  };

  assert.deepEqual(resolveInboxTargets(client, {
    repo: 'owner/repo',
    eventName: 'workflow_run',
    eventPath: 'unused-with-eventPayload',
    eventPayload: {
      workflow_run: {
        name: 'Template Fitness',
        workflow_id: 280258753,
        path: '.github/workflows/template-fitness.yml',
        conclusion: 'failure',
        event: 'pull_request',
        pull_requests: [{ number: 73 }],
      },
    },
  }), [{ pr: 73 }]);
});

test('workflow_run direct targets fail closed above 100 pull requests', () => {
  const client = {
    json(args) {
      if (args.some((arg) => String(arg).startsWith('repos/owner/repo/actions/workflows/'))) {
        return { id: 280258753, path: '.github/workflows/template-fitness.yml', state: 'active' };
      }
      throw new Error(`unexpected call: ${args.join(' ')}`);
    },
  };

  assert.throws(() => resolveInboxTargets(client, {
    repo: 'owner/repo',
    eventName: 'workflow_run',
    eventPath: 'unused-with-eventPayload',
    eventPayload: {
      workflow_run: {
        name: 'Template Fitness',
        workflow_id: 280258753,
        path: '.github/workflows/template-fitness.yml',
        conclusion: 'success',
        event: 'pull_request',
        pull_requests: Array.from({ length: 101 }, (_, index) => ({ number: index + 1 })),
      },
    },
  }), /more than 100/);
});

test('workflow_run fallback admits exactly 100 pull request associations', () => {
  const associations = Array.from({ length: 100 }, (_, index) => ({
    number: index + 1,
    state: 'open',
  }));
  const client = {
    json(args) {
      const endpoint = args.find((arg) => String(arg).startsWith('repos/owner/repo/'));
      if (endpoint?.includes('/actions/workflows/')) {
        return { id: 280258753, path: '.github/workflows/template-fitness.yml', state: 'active' };
      }
      if (endpoint?.endsWith('/pulls?per_page=100')) return associations;
      if (endpoint?.endsWith('/pulls?per_page=100&page=2')) return [];
      if (args[0] === 'pr' && args[1] === 'view') {
        const number = Number(args[2]);
        return { number, state: 'OPEN', isDraft: number === 1 };
      }
      throw new Error(`unexpected call: ${args.join(' ')}`);
    },
  };

  const targets = resolveInboxTargets(client, {
    repo: 'owner/repo',
    eventName: 'workflow_run',
    eventPath: 'unused-with-eventPayload',
    eventPayload: {
      workflow_run: {
        name: 'Template Fitness',
        workflow_id: 280258753,
        path: '.github/workflows/template-fitness.yml',
        conclusion: 'success',
        event: 'pull_request',
        head_sha: 'abc123',
        pull_requests: [],
      },
    },
  });

  assert.equal(targets.length, 100);
  assert.deepEqual(targets[0], { pr: 1 });
  assert.deepEqual(targets[99], { pr: 100 });
});

test('manual recovery fails closed rather than fan out above 100 open PRs', () => {
  const client = {
    json(args) {
      if (args[0] === 'pr' && args[1] === 'list') {
        return Array.from({ length: 101 }, (_, index) => ({ number: index + 1 }));
      }
      throw new Error(`unexpected call: ${args.join(' ')}`);
    },
  };

  assert.throws(() => resolveInboxTargets(client, {
    repo: 'owner/repo',
    eventName: 'workflow_dispatch',
    eventPath: 'unused-with-eventPayload',
    eventPayload: { inputs: {} },
  }), /more than 100/);
});

test('exit policy distinguishes waiting state from agent attention', () => {
  assert.equal(shouldExitNonzero({
    clean: false,
    agentAttention: false,
  }, {
    assertClean: true,
  }), true);

  assert.equal(shouldExitNonzero({
    clean: false,
    agentAttention: false,
  }, {
    assertNoAgentAttention: true,
  }), false);

  assert.equal(shouldExitNonzero({
    clean: false,
    agentAttention: true,
  }, {
    assertNoAgentAttention: true,
  }), true);

  assert.equal(shouldExitNonzero({
    clean: true,
    agentAttention: false,
  }, {
    assertNoAgentAttention: true,
  }, [{ name: 'publish inbox status' }]), true);

  assert.equal(shouldExitNonzero({
    clean: true,
    agentAttention: false,
  }, {
    assertNoAgentAttention: true,
  }, [{ name: 'update sticky inbox comment' }]), false);
});

test('label sync adds and removes based on agentAttention', () => {
  const client = fakeClient();
  syncAttentionLabel(client, { repo: 'owner/repo', pr: 1, agentAttention: true }, defaultAttentionLabel);
  syncAttentionLabel(client, { repo: 'owner/repo', pr: 1, agentAttention: false }, defaultAttentionLabel);

  assert.deepEqual(client.calls.map((call) => call.args.slice(0, 5)), [
    ['api', '-X', 'POST', 'repos/owner/repo/issues/1/labels', '-f'],
    ['api', '-X', 'DELETE', 'repos/owner/repo/issues/1/labels/agent-attention'],
  ]);
});

test('label provisioning is idempotent for already-existing labels', () => {
  const client = fakeClient();
  ensureLabel(client, 'owner/repo', defaultAttentionLabel);

  assert.equal(client.calls[0].options.allowError, true);
  assert.deepEqual(client.calls[0].args.slice(0, 4), ['api', '-X', 'POST', 'repos/owner/repo/labels']);
});

test('status publishing writes durable state to the PR head commit', () => {
  const client = fakeClient();
  publishStatus(client, {
    repo: 'owner/repo',
    pr: 1,
    url: 'https://github.com/owner/repo/pull/1',
    headRefOid: 'abc123',
    statusState: 'failure',
    statusDescription: '1 agent-actionable item(s)',
  });

  const post = client.calls.find((call) => call.args.includes('repos/owner/repo/statuses/abc123'));
  assert.ok(post);
  assert.deepEqual(post.args.slice(0, 4), ['api', '-X', 'POST', 'repos/owner/repo/statuses/abc123']);
  assert.ok(post.args.includes('state=failure'));
  assert.ok(post.args.includes('context=agent-inbox-clean'));
});

test('status publishing sends pending when the exact head awaits rule review', () => {
  const client = fakeClient();
  const result = analyzeInbox(data({
    prView: { author: { login: 'author', id: 'U_author' } }, ruleScope: { needed: true },
  }));
  publishStatus(client, result);

  const post = client.calls.find((call) => call.args.includes('repos/owner/repo/statuses/abc123'));
  assert.ok(post?.args.includes('state=pending'));
});

test('status publishing skips unchanged head status', () => {
  const client = fakeClient({
    responses: {
      'repos/owner/repo/commits/abc123/statuses': [
        { context: 'agent-inbox-clean', state: 'success', description: 'PR agent inbox is clean' },
      ],
    },
  });

  const outcome = publishStatus(client, {
    repo: 'owner/repo',
    pr: 1,
    url: 'https://github.com/owner/repo/pull/1',
    headRefOid: 'abc123',
    statusState: 'success',
    statusDescription: 'PR agent inbox is clean',
  });

  assert.deepEqual(outcome, { skipped: true });
  assert.equal(client.calls.some((call) => call.args.includes('repos/owner/repo/statuses/abc123')), false);
});

test('sticky comment updates the newest well-formed inbox report', () => {
  const client = fakeClient({
    responses: {
      'repos/owner/repo/issues/1/comments?per_page=100&page=1': [
        { id: 11, body: '<!-- agent-inbox:v1 -->\nordinary comment', user: { login: 'reviewer' } },
        { id: 12, body: '<!-- agent-inbox:v1 -->\n# PR Agent Inbox\nold report', user: { login: 'github-actions[bot]' } },
        {
          id: 13,
          body: '<!-- agent-inbox:v1 -->\n# PR Agent Inbox\nnewer report',
          user: { login: 'rbudnar' },
          author_association: 'OWNER',
        },
      ],
    },
  });

  updateStickyComment(client, {
    repo: 'owner/repo',
    pr: 1,
    clean: true,
    agentAttention: false,
    statusState: 'success',
    items: [],
    nativeProtection: {},
  });

  const patch = client.calls.find((call) => call.args.includes('repos/owner/repo/issues/comments/13'));
  assert.ok(patch);
  assert.equal(client.calls.some((call) => call.args.includes('repos/owner/repo/issues/comments/11')), false);
  assert.equal(client.calls.some((call) => call.args.includes('repos/owner/repo/issues/comments/12')), false);
});

test('sticky comment ignores untrusted marker spoof comments', () => {
  const client = fakeClient({
    responses: {
      'repos/owner/repo/issues/1/comments?per_page=100&page=1': [
        { id: 12, body: '<!-- agent-inbox:v1 -->\n# PR Agent Inbox\ntrusted report', user: { login: 'github-actions[bot]' } },
        {
          id: 13,
          body: '<!-- agent-inbox:v1 -->\n# PR Agent Inbox\nspoofed report',
          user: { login: 'outside-contributor' },
          author_association: 'CONTRIBUTOR',
        },
      ],
    },
  });

  updateStickyComment(client, {
    repo: 'owner/repo',
    pr: 1,
    clean: true,
    agentAttention: false,
    statusState: 'success',
    items: [],
    nativeProtection: {},
  });

  const patch = client.calls.find((call) => call.args.includes('repos/owner/repo/issues/comments/12'));
  assert.ok(patch);
  assert.equal(client.calls.some((call) => call.args.includes('repos/owner/repo/issues/comments/13')), false);
});

test('sticky comment update failure does not create a duplicate inbox report', () => {
  const denied = new Error('gh: Resource not accessible by integration (HTTP 403)');
  const client = fakeClient({
    responses: {
      'repos/owner/repo/issues/1/comments?per_page=100&page=1': [
        {
          id: 13,
          body: '<!-- agent-inbox:v1 -->\n# PR Agent Inbox\nnewer report',
          user: { login: 'rbudnar' },
          author_association: 'OWNER',
        },
      ],
      'repos/owner/repo/issues/comments/13': denied,
    },
  });
  const warnings = [];

  const failures = publishInboxSideEffects(client, {
    repo: 'owner/repo',
    pr: 1,
    clean: true,
    agentAttention: false,
    statusState: 'success',
    items: [],
    nativeProtection: {},
  }, {
    updateComment: true,
  }, {
    onWarning: (message) => warnings.push(message),
  });

  assert.equal(failures.length, 1);
  assert.match(warnings[0], /update sticky inbox comment failed/);
  assert.equal(
    client.calls.some((call) => call.args.includes('-X')
      && call.args.includes('POST')
      && call.args.includes('repos/owner/repo/issues/1/comments')),
    false,
  );
});

test('publishing side effects continue when write permissions are unavailable', () => {
  const denied = new Error('gh: Resource not accessible by integration (HTTP 403)');
  const client = fakeClient({
    responses: {
      'repos/owner/repo/issues/1/comments?per_page=100&page=1': [],
      'repos/owner/repo/issues/1/comments': denied,
      'repos/owner/repo/commits/abc123/statuses': [],
      'repos/owner/repo/statuses/abc123': denied,
    },
  });
  const warnings = [];

  const failures = publishInboxSideEffects(client, {
    repo: 'owner/repo',
    pr: 1,
    headRefOid: 'abc123',
    clean: false,
    agentAttention: false,
    inboxState: 'waiting',
    statusState: 'success',
    statusDescription: 'No agent-actionable inbox items',
    items: [],
    nativeProtection: {},
  }, {
    updateComment: true,
    publishStatus: true,
    statusContext: 'agent-inbox-clean',
  }, {
    onWarning: (message) => warnings.push(message),
  });

  assert.equal(failures.length, 2);
  assert.equal(warnings.length, 2);
  assert.match(warnings[0], /update sticky inbox comment failed/);
  assert.match(warnings[1], /publish inbox status failed/);
  assert.ok(client.calls.some((call) => call.args.includes('repos/owner/repo/statuses/abc123')));
});

function data(overrides = {}) {
  return {
    repo: 'owner/repo',
    pr: 60,
    prView: {
      number: 60,
      url: 'https://github.com/owner/repo/pull/60',
      title: 'Example PR',
      isDraft: false,
      reviewDecision: null,
      mergeStateStatus: 'CLEAN',
      statusCheckRollup: [],
      latestReviews: [],
      headRefOid: 'abc123',
      headRefName: 'feature',
      baseRefName: 'main',
      ...(overrides.prView ?? {}),
    },
    reviewThreads: overrides.reviewThreads ?? [],
    reviewComments: overrides.reviewComments ?? [],
    issueComments: overrides.issueComments ?? [],
    reviews: overrides.reviews ?? [],
    ruleScope: overrides.ruleScope ?? { needed: false },
    branchProtection: Object.hasOwn(overrides, 'branchProtection') ? overrides.branchProtection : {
      required_status_checks: { contexts: [] },
    },
  };
}

function thread(overrides = {}) {
  return {
    id: overrides.id ?? 'thread-1',
    isResolved: overrides.isResolved ?? false,
    isOutdated: overrides.isOutdated ?? false,
    comments: {
      nodes: [
        {
          id: 'comment-1',
          url: 'https://example/thread',
          body: overrides.body ?? 'Please fix this.',
          author: { login: 'reviewer' },
        },
      ],
    },
  };
}

function snapshot(fingerprint, inboxState) {
  return {
    fingerprint,
    result: {
      headRefOid: 'abc123',
      inboxState,
    },
  };
}

function fakeClient({ responses = {} } = {}) {
  return {
    calls: [],
    json(args, callOptions = {}) {
      this.calls.push({ method: 'json', args, options: callOptions });
      const key = args.includes('graphql')
        ? 'graphql'
        : (args.find((arg) => Object.hasOwn(responses, arg)) ?? args.at(-1));
      if (Object.hasOwn(responses, key)) {
        if (responses[key] instanceof Error) throw responses[key];
        return responses[key];
      }
      return {};
    },
    text(args, callOptions = {}) {
      this.calls.push({ method: 'text', args, options: callOptions });
      return '';
    },
  };
}
