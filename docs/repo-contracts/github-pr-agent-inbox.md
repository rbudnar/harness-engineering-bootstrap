---
status: active
owner: HEB maintainers
source_of_truth: GitHub Actions security guidance, REST and GraphQL APIs, and branch protection
last_reviewed: 2027-01-01
review_after: 2027-04-01
provenance: Event-driven Agent Inbox dogfooding contract
---

# GitHub PR Agent Inbox

Read this before changing either Inbox workflow, `scripts/pr-agent-inbox.mjs`, or PR-readiness dogfooding rules.

## Contract

- `agent-inbox-clean` fails on open threads or agent-actionable work, stays pending on missing rule evidence, and names the reviewer when a needed rule review finished. Native review, conversation, branch freshness, and required-check gates remain authoritative.
- The trusted publisher compares merge base to exact head using full history and `gh` credentials. Mark rule-holding runners. Rule, check, decision record, and matching judgment-rule changes need review. Lookup errors wait; thread or review API errors fail the run.
- Count the hosted bot's GraphQL author ID and complete v1 summary for exact head only when `IssueComment.editor` is null (unedited) or the bot and all threads are resolved. For missing, stale, or unknown state, comment `@codex review`.
- An owner, member, or collaborator may submit an exact-head human review ending with `Rule review: clean`, `Rule review: blocked`, or `Rule review: loosened`, excluding bots and the author’s login and node ID. Report each broken or loosened rule/check as P1.
- Keep loosening threads open until they quote owner approval; the gate uses GitHub's resolution state. A human `loosened` tag needs a finding from that review; an unsettled `loosened` waits regardless of other clean reviews. Record native override reasons.
- See [Codex review](https://learn.chatgpt.com/docs/third-party/github), [REST reviews](https://docs.github.com/en/rest/pulls/reviews#list-reviews-for-a-pull-request), and [trusted publisher guidance](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target).
- The sticky comment uses `<!-- agent-inbox:v1 -->`; unresolved GraphQL review threads, active requested-changes reviews, draft state, merge conflicts, branch-behind state, and required checks feed the portable state model.
- The Inbox has no polling schedule. Wakeups are base-owned PR events, trusted hosted summary creation or bot-authored edits, an exact authorized `/agent-inbox refresh`, exact or bounded manual dispatch, successful Inbox Signals, and completed Template Fitness runs.
- Review and review-comment events enter only through `.github/workflows/pr-agent-inbox-signal.yml`. That workflow is a GitHub-hosted, one-minute, zero-permission no-op: no checkout, artifact, cache, secret, event interpolation, or PR code execution. The publisher consumes no upstream data or code; it treats the completion only as a wakeup and rereads current GitHub API state.
- `workflow_run` admission binds the payload to the current active canonical workflow ID and path, not its mutable name. `Template Fitness` additionally binds its sealed live workflow ID. The signal title must exactly anchor the PR number.
- Both workflows use `ubuntu-latest`. This public personal-account repository must not use a persistent self-hosted runner for Inbox work.
- The resolver checks out only the exact route-time default-branch OID with credentials disabled. After the per-PR queue, the publisher requires exact route-time versus current default-branch name/OID equality, revalidates the event and current open PR, and again executes only that base-owned OID. It never checks out or executes PR-head content.
- Resolution and publication are separate phases with least job permissions. Publication writes `pending` on the freshly observed head before comment or label mutation, performs a bounded stable current-state reread, then updates the comment/label and writes the final status. Non-convergence leaves the durable status pending and fails closed.
- Check suppression is an exact canonical workflow/job pair. `PR Agent Inbox / resolve-targets`, `PR Agent Inbox / agent-inbox`, and `PR Agent Inbox Signal / signal` are ignored; the same job under another workflow, or another job under the same workflow, remains observable. The scalar `agent-inbox-clean` commit status is ignored separately.
- Every target shares `pr-agent-inbox-pr-<number>` concurrency with `cancel-in-progress: false`. GitHub may have A running and B pending when C arriving replaces B. This is safe because B carries no unique data, and C performs a post-queue current-state reread that subsumes both wakeups.
- Manual empty-input recovery enumerates at most 100 open PRs, includes drafts, deduplicates targets, and fails closed above the bound. Each queued job revalidates only its own target rather than recomputing the full fanout. Empty workflow-run PR associations use a bounded commit-to-open-PR fallback that also retains drafts.
- Comment and label failures are warnings so the normalized result remains visible. Failure to publish the durable status is fatal. Trusted sticky-comment selection prevents an untrusted marker spoof from creating or capturing the report.

## Fork and recovery semantics

GitHub may suppress, delay, require approval for, fail, or cancel a public-fork signal run. The Inbox therefore does not promise immediate review-event convergence when a signal does not successfully complete. Native GitHub review gates remain authoritative during that interval. An exact authorized `/agent-inbox refresh`, PR-specific manual dispatch, bounded manual recovery, or the next admitted event rereads and republishes current state. There is no webhook daemon, new service, secret, or scheduled fallback.

GitHub Actions has no immutable base-owned `pull_request_review_thread` trigger. Thread-resolution convergence has the same bounded recovery paths.

## Validation

- `node --test scripts/pr-agent-inbox.test.mjs scripts/pr-agent-inbox-event-driven-contract.test.mjs`
- `node scripts/template-fitness.mjs`
- `node scripts/harness-doctor.mjs`
- Manual dispatch against a real open PR after the workflows are present on the default branch

## Lift-and-shift

Copy both workflows, Inbox and lookup scripts, and tests. Verify producer paths and IDs, reviewer ID, required checks, permissions, and fitness ownership. Keep the publisher base-owned. With neither hosted review nor a second account, pass `--report-rule-review` to show rule state without gating.

## Revisit

Revisit if GitHub adds a first-class base-owned review-thread trigger, changes fork workflow approval semantics, changes required-check API shape, or the Inbox has two false positives or two missed actionable states in one month.
