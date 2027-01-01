# Changelog

Released HEB sections use `## vX.Y.Z - YYYY-MM-DD`; see `docs/releases.md` for the full release-note contract.

## Unreleased

### Summary

- Every active decision now says what stops a violation, and a blocking gate checks that.

### Template Changes

- Decision records get a `Guard:` line: a named check that blocks merge or release, best with its bad case as a test in the same command, `review only` with a reason, or `open` with an issue. Loosening a guard needs the owner's quoted words. This replaces the optional "Review rules" field.
- Architecture Enforcement now has a table: kind of rule, sensor that works, where it blocks, bad case, blind spot. It also names three holes that leave every check green.
- A fix that removes, bypasses or adds a fallback around a structural mechanism without a known cause is rejected, in the always-on rules, the review rules and the simple architecture reference.

### Planner And Metadata

- `harness-doctor.mjs --decision-gate <base ref>` exits 1 on an active decision without a valid guard, on a step or job with the literal `if: false` or `continue-on-error: true`, on an index row or link without its own record, on an ID used twice, and on a status that differs. `--required-on <branch>` also asks GitHub whether the named statuses are required; exit 2 means that it could not look. The audit mode still exits 0.
- The doctor now recognizes decision files named by number only, such as `001-title.md`, and log headings without a colon, such as `## D-1 Title`. It skipped both without a word.
- Bootstrap plans name the decision gate under decision memory.

### Migration

- Copy the new doctor, run the decision gate once, and put the IDs it prints into `docs/decision-guard-debt.txt`. Add the gate to the quality gate with full Git history, and make that status required on the host. From then on a new or changed decision needs its own guard, and the list only gets shorter.
- Retire overtaken decisions first, so nobody builds a check for them.

### Validation

- `node --test scripts/harness-doctor.test.mjs` covers adoption by an old repository, missing and switched-off checks, index mismatches, owner approval and the shrinking list.
- This repository runs the gate on its own `docs/decisions.md`.

### Rollback

- Remove the gate step and `docs/decision-guard-debt.txt`. The `Guard:` lines are plain text and can stay.

## v0.5.0 - 2026-12-28

### Summary

### Template Changes

- Define what counts as proof in `docs/testing.md`: assert known contents, never pass on zero inspected items, and report an improvement only when it exceeds measured noise.

### Planner And Metadata

- Harness doctor warns with `nothing-audited` instead of printing OK when it finds no files to check.

### Migration

### Validation

- CI and the weekly report now run every `scripts/*.test.mjs` file instead of a hand-kept list, and the template's quality gate must fail on zero selected tests.
- `benchmark-runner.mjs validate-results` fails on a file without rows, and `harness-doctor.mjs` rejects a `--repo` that is not a directory with one sentence.

### Rollback

## v0.4.0 - 2026-12-21

### Summary

### Template Changes

- Add portable simple architecture defaults for domain ownership, code placement, and review of structural changes.

### Planner And Metadata

- Point bootstrap plans to the simple architecture defaults even when an architecture document already exists.

### Migration

- In existing repos, record domain owners in the architecture docs, condense the opening rules and code-placement guidance into the existing agent instructions, and route structural changes to the complexity budget and review. Treat equivalent existing guidance as already satisfied. Direct adoption needs no reinstall or version metadata change.

### Validation

### Rollback

- Revert the adoption edits in the target repo. If they were applied as a versioned update, restore the previous accepted HEB version metadata with those edits.

## v0.3.0 - 2026-11-20

### Summary

- Made the durable-documentation boundary explicit so repository docs retain enduring authority instead of accumulating task history.
- Gave stalled PR reviews an exit and routed PR evidence to existing checks, events, and independent reviewers.
- The warning-mode doctor now flags single decision logs over 1,000 lines, missing recognizable preamble index links, and duplicate IDs in supported decision layouts. These findings preserve exit code zero.

### Template Changes

- Routed rollout status, temporary inventories, implementation sequencing, and one-time checklists to issues, PRs, or ignored task state; checked-in execution plans remain a bounded exception with an explicit retirement rule.
- Added a default ceiling of five distinct reviewed heads for stalled PRs, with owner escalation and the same-family recurrence stop.
- Added a measurable applicability rule and short proof for conditional PR evidence about an unchanged surface.
- Replaced author observation checkboxes in the recommended PR form with CI or PR events and attributed review markers. Kept legacy checkbox guidance for historical data.

### Planner And Metadata

- Changed the bootstrap planner to check the exact task-state candidate through a shell-independent Git invocation, recommend it only when verified ignored, keep that subtree out of later surveys, and present checked-in active plans only as a durable-coordination exception.
- Bumped bootstrap-plan JSON to schema version 2 for the changed plan-path contract.

### Migration

- Apply the review ceiling where loops recur. When adopting the PR evidence changes, update the local form and any preflight rules together, and preserve author attribution in historical metrics.
- Update the vendored doctor if needed and sample the new warnings locally or in an advisory PR job for one audit cycle before enabling them in a scheduled report that escalates every warning. Revisit the index heuristic if legitimate layouts repeatedly warn.

### Validation

- `node scripts/template-fitness.mjs`
- Review a stalled-round transcript, the equal/different/unknown evidence cases, and source attribution for event, review, and author observations.
- `node --test scripts/harness-doctor.test.mjs scripts/weekly-harness-report.test.mjs`

### Rollback

- Revert the durable-documentation rule and its two anti-bloat anchors together.
- Revert the local review rule if it obscures blockers. Revert the local PR form and dependent preflight changes together if the cutover breaks valid PRs.
- Restore the previous doctor and decision-audit guidance to roll back these warnings.

## v0.2.0 - 2026-08-26

### Summary

- Aligned template doctrine with current Anthropic (Claude Opus 5) and OpenAI (GPT-5.6 series) model guidance: audit prompt-side verification scaffolding at model upgrades, treat reasoning effort as a control knob, guard against model-initiated subagent sprawl and invented scope, and prefer provider-native context management over hand-rolled session persistence.
- Added the first HEB benchmark protocol so empirical validation can measure repeated self-correction against simpler context baselines before a runner exists.
- Added a minimal HEB benchmark runner and JSONL result schema so the first pilot can prepare pinned fixtures and compare partial-telemetry rows reproducibly.
- Added the first directional HEB benchmark pilot report and raw JSONL result artifact, with explicit caveats that the tiny manual-adapter suite does not justify broad performance claims.
- Added benchmark governance rules so pilot results drive scoped template, planner, dogfooding, or roadmap decisions without promoting unsupported performance claims.
- Added benchmark result provenance for observed model identity and model-routing evidence so product-agent runs do not get overstated as raw model comparisons.
- Added a benchmark summary helper, fresh-run loop, and public benchmark source catalog so regular HEB eval runs can stay reproducible without confusing local fixture pilots with external leaderboards.
- Clarified that the first HEB benchmark pilot uses a committed local public-style fixture rather than an imported public benchmark suite.
- Added a bounded #70 benchmark comparison report, WSL-aware Terminal-Bench Harbor comparison runner, and Terminal-Bench repo contract, keeping local HEB pilot results separate from public external benchmark adapter evidence.
- Guarded model-backed Terminal-Bench comparison jobs against repo-local raw artifact reuse while keeping compact review summaries local.
- Clarified local coding-agent and agent-runtime sandbox guidance so host-side consumers of agent-written files and privileged local daemons are part of boundary review.
- Added a PR Agent Inbox check that keeps a sticky PR status comment current and fails while agent-actionable review or merge-readiness work remains.
- Replaced scheduled PR Agent Inbox sweeps with GitHub-hosted event-driven review signals, exact producer wakeups, and bounded explicit recovery.

### Template Changes

- Added prompt-side scaffolding (verification/recheck steps, narration rules, effort settings) to the Harness Replaceability model-upgrade review scope.
- Qualified Harness Self-Correction so generic self-review prompting is added only after a measured miss on the current model, while repository- or platform-mandated verification remains required.
- Named model-initiated over-delegation as a multi-agent failure mode with delegation-criteria and deterministic-cap remedies.
- Added invented-scope drift to handoff/migration scope guidance and provider-native compaction preference to the task-contracts module.
- Tightened the human-guide and agent-runtime sandbox model guidance to include host-trust handoffs from agent-written workspace files and local daemons without adding a new optional module.

### Planner And Metadata

- Added repo-contract routing for GitHub PR inbox automation semantics and included the inbox classifier tests in CI and weekly harness reporting.
- Added benchmark-runner tests to CI and weekly harness reporting so the empirical-validation path stays mechanically checked before the first pilot.
- Documented the portable lift-and-shift adoption path for applying the PR Agent Inbox to sibling repositories.
- Adjusted the PR Agent Inbox workflow so `agent-inbox-clean` reflects agent actionability: waiting-only states publish a green status while the sticky inbox comment and native GitHub gates still show required human review or other non-agent waits.
- Made PR Agent Inbox sticky comment updates idempotent across local maintainer and GitHub Actions refreshes so one PR keeps one durable inbox post.
- Hardened PR Agent Inbox workflow input handling by passing the target PR through a quoted environment variable instead of interpolating the Actions expression inside shell.
- Added a PR Agent Inbox bootstrap guard for review/comment workflows that see newer workflow YAML before the base script supports the matching CLI flags.
- Granted the PR Agent Inbox workflow `pull-requests: write` permission so sticky comment and label publication no longer 403 on PR issue-comment writes.

### Migration

### Validation

### Rollback

## v0.1.1 - 2026-06-26

### Summary

- Aligned HEB with the public `AGENTS.md` and Agent Skills `SKILL.md` standards while keeping optional skills trigger-gated.
- Clarified the README front door so first-time downstream users can run the read-only bootstrap planner without hunting through repo-internal dogfooding notes.
- Added private package metadata, npm publish guards, and a `harness-bootstrap` bin so the read-only planner can run from a checkout or GitHub package spec without publishing to npm.
- Added `harness-bootstrap init` as a dry-run first-time bootstrap command while keeping `--write` explicitly unsupported.
- Clarified package-bin bootstrap docs so consumers use the working `#main` GitHub package spec until a post-`v0.1.0` stable tag includes package metadata.
- Added a trigger-gated `contract-memory` Agent Skill prototype as the first progressive-disclosure optional module.
- Added compact trigger-gated examples for data and repo contract shapes.
- Added a warning-mode `harness-doctor` audit for durable-memory metadata, route rot, and always-on leakage, with CI/release automation and Markdown fence hardening so humans do not have to remember to run it.
- Made downstream bootstrap acceptance require wiring the harness doctor or validator into the target repo's quality gate and CI or equivalent automation by default.
- Added a compact long-running handoff/resume contract and failure-to-memory classifier so repeated misses can become the smallest durable harness update instead of chat-only lore, while leaving provider-native compaction and summarization behavior outside HEB's scope.
- Added activation-mode vocabulary so downstream repos can distinguish always-on, path/glob, description-triggered, and manual context surfaces without turning provider adapters into divergent sources of truth.
- Pointed repo-local skill guidance at the public Agent Skills specification for both this repo and downstream template consumers.
- Updated the MCP specification reference to the current dated version (2025-11-25).
- Hardened `scripts/scout-ledger-index.mjs` so malformed historical ledger rows no longer break the scout's mechanical dedupe path.
- Tightened Copilot adapter guidance so `.github/copilot-instructions.md` remains available for Copilot custom-instruction routes without mirroring root `AGENTS.md`.
- Added weekly HEB dogfooding reports with standing issue notification, artifacts, and problem-issue creation when harness checks fail or doctor warnings appear.

### Template Changes

- Documented HEB as a governance layer over `AGENTS.md`, with optional procedural capabilities packaged as Agent Skills-standard `SKILL.md` directories only when smaller controls are insufficient.
- Clarified that `.github/copilot-instructions.md` should stay a thin Copilot adapter rather than a duplicate copy of root `AGENTS.md`.
- Added a Getting Started section with requirements, clone/run commands, Windows usage, output sections to review, and the update-mode command.
- Split deeper measurement-layer implementation guidance into a routed template reference and tightened the main-template line budget.
- Added a compact contract-memory skill and routed contract shapes for data/repo contract work without making contract folders mandatory.
- Tightened task-contract guidance with current-state, known-failure, resume-preflight, closeout, and promotion-candidate fields for handoff-heavy work.
- Mapped HEB instruction files, provider adapters, skills, and routed docs to activation modes while keeping `AGENTS.md` canonical.

### Planner And Metadata

- Added template-fitness validation for repo-local `SKILL.md` packages so future repository skills use valid standard frontmatter.
- Included repo-local skills in the GitHub package file list when skills are present and advertised from packaged docs.
- Added package metadata validation, release-preparation version sync, and release-workflow staging for `package.json`.
- Added a weekly harness report workflow and report generator so this repo gets scheduled HEB health summaries instead of relying on manual checks.
- Updated the read-only bootstrap planner so required-core and validation output call for automatic downstream harness-doctor or validator runs, recognize existing doctor controls, and avoid manual reminders.
- Rendered activation assumptions in Markdown and JSON planner output so downstream bootstrap reviews can distinguish always-on, path/glob, description-triggered, and manual context surfaces.
- Ignored local `.worktrees` helper checkouts during planner surveys so generated plans do not double-count agent-created working copies.

### Migration

### Validation

- `node --test scripts/harness-bootstrap-plan.test.mjs`
- `node --test scripts/harness-doctor.test.mjs`
- `node --test scripts/package-entrypoint.test.mjs`
- `node --test scripts/prepare-stable-release.test.mjs`
- `node --test scripts/scout-ledger-index.test.mjs`
- `node --test scripts/weekly-harness-report.test.mjs`
- `node scripts/template-fitness.mjs`
- `node scripts/harness-doctor.mjs`
- `node scripts/harness-bootstrap-plan.mjs --repo .`

### Rollback

## v0.1.0 - 2026-05-30

### Summary

- Initial versioned HEB release for bootstrapping thin, task-routed agent harnesses and testing version-aware updates in consuming repositories.
- Defines the release policy needed before treating `--target-version` as a public update contract.
- Adds automated stable GitHub Releases for merged PRs with explicit release labels.
- Clarifies release-note classification and generated changelog formatting after PR review.

### Template Changes

- Added durable plan lifecycle guidance for active plan artifacts, execution preflight, single-agent phase separation, explicit rejection of untriggered modules, and progress-log handoff.
- Added implementation-time decision-surface and defect-family guidance so repeated same-class review findings become modeled fixes with regression matrices instead of point patches.
- Added `docs/releases.md` as the source for HEB versioning, tag format, release-note format, accepted metadata fields, and rollback expectations.
- Added `deferred` to the release-note classification outcomes consuming repositories can record during update planning.
- Documented stable release labels and ruleset bypass expectations so release automation stays intentional.
- Clarified that `release:current` is exceptional bootstrap/recovery/admin machinery; normal ongoing stable releases use `release:patch` or `release:minor`.

### Planner And Metadata

- Added a read-only bootstrap planner CLI with markdown and JSON output, fixture tests, and CI coverage so agents can produce review-ready harness setup plans before writing target-repo files.
- Added update-mode planning, template version metadata, rollback guidance, and a `VERSION` fitness check so already-bootstrapped repositories can move between template releases without manual chat relay.
- Aligned planner update output with the release policy by naming `docs/releases.md`, `v<VERSION>` tags, and the accepted metadata fields.
- Added a release-preparation helper that promotes `CHANGELOG.md` release notes, bumps `VERSION` for patch/minor releases, and emits GitHub Release notes.
- Preserved a blank line after generated release headings so patch and minor release sections match the documented changelog shape.
- Added a guard that blocks `release:current` when `CHANGELOG.md` still has pending `## Unreleased` notes.
- Used a trusted merged-PR trigger for stable releases so fork-origin PRs can release after merge without checking out unmerged fork code.
- Let release reruns recover a missing GitHub Release from an existing reachable tag after `main` has advanced.
- Refuse to guess release semantics when `main` advances before the expected release tag exists.

### Migration

- First-time consumers can run the planner in bootstrap mode and record accepted metadata after validation.
- Already-bootstrapped consumers should run update mode with `--target-version v0.1.0`, classify each release-note item, and record accepted, rejected, deferred, validation, and rollback metadata only after validation passes.
- Use `release:current` to publish the current `VERSION` without a bump, or `release:patch` / `release:minor` to create the next stable release after merge.

### Validation

- `node --test scripts/prepare-stable-release.test.mjs`
- `node --test scripts/harness-bootstrap-plan.test.mjs`
- `node scripts/template-fitness.mjs`
- `node scripts/harness-bootstrap-plan.mjs --repo .`
- `node scripts/harness-bootstrap-plan.mjs --repo . --mode update --target-version v0.1.0`

### Rollback

- Before publishing a tag, abandon the release branch and leave `VERSION` plus metadata unchanged.
- Delete a generated GitHub Release and tag, then revert the release commit when a patch or minor release created one.
- After a consuming repo accepts the release, roll back by reverting the update PR, restoring previous `docs/harness-version.json` or `.harness/harness-version.json`, rerunning validation, and recording the rollback note.

## Pre-release History

## 2026-05-25

- Clarified agent-runtime safety guidance: high-impact tool actions should use deterministic pre-action authorization or explicit confirmation outside model judgment, fail closed when policy context is missing, and audit allow/deny decisions.

## 2026-05-24

- Added `scripts/scout-ledger-index.mjs` to build a compact dedupe index for the scout JSONL ledger, reducing re-review and attention dilution as the ledger grows.

## 2026-05-23

- Improved OTel routing in agent-runtime guidance: prefer GenAI semantic conventions (`gen_ai.*`) and document emitted semconv version and stability opt-in decisions.

## 2026-05-22

- Clarified MCP safety guidance: treat MCP server capability/scope broadening as an execution-surface change requiring re-approval, not only launch/config changes.

## 2026-05-21

- Clarified agent-runtime safety guidance for MCP: when STDIO servers are launched from local config, treat config and server registration/install changes as execution-surface changes and require allowlists/sandboxing where practical.

## 2026-05-20

- Clarified the dogfooding automation loop: accepted candidates may produce a `codex/` PR after proposal-gate validation, run the shipping process, and notify when ready for human review.
- Required template rule changes to update this repo's dogfooding contract or validator in the same PR when the new rule changes the template's own best practices.
- Added a dogfooding harness for this template repo: thin `AGENTS.md`, `docs/dogfooding.md`, and a `node scripts/template-fitness.mjs` anti-bloat gate.
- Added thin Claude, Gemini, and Copilot adapters that route back to `AGENTS.md` instead of duplicating repository instructions.
- Clarified scout-digest intake: split multi-recommendation reports into one sourced proposal per recommendation before running the gate.
- Documented the daily automation contract: generate sourced proposal files outside the repo, run the fitness gate, and report accepted, rejected, corrected, and skipped items separately.
- Added GitHub Actions coverage for the template fitness check so automation PRs get a deterministic context-bloat signal.

## 2026-05-19

- Added semantic-scope guidance for broad migrations: handoff claims must be verified, user-visible payoff must be stated, scope-thrash gets PR markers, and adversarial review is not treated as semantic validation.
- Tightened optional-module admission criteria and added explicit self-correction rules for missed ADRs, stale context, wrong commands, missing guides/sensors, and repeated agent mistakes.

## 2026-05-18

- Added layer-map, progressive-disclosure, OTel/MCP, fault-injection, adversarial-validation, code-search-adapter, and decision-observability guidance as triggered additions.
- Added triggered guidance for behavioral drift anchors, source-traced evidence packs, evaluation adapters, programmatic state surfaces, control priority layers, and multi-agent handoff patterns.
- Added triggered agent-runtime safety guidance and replaceability review triggers for capability-era harness scaffolding.

## 2026-05-01

### Implementation refinements

- Clarified implementation guidance for internal data stores, health-report advisory exits, harnessify split-out, skill creation gates, MECE promotion, ADR filename conventions, and decision-file redirect shims.
- Tightened ADR routing guidance so large decision files require an authoritative compact index, with split ADR files as the default at threshold unless a temporary accepted gap is recorded.

### Context maps and review harness

- Added optional `llms.txt` / `llms-full.txt` context maps for URL-first or remote-agent bootstrapping.
- Added resolver MECE guidance so skill, task, and decision routes avoid accidental overlap and obvious gaps.
- Added a harnessify / workflow-to-control path for turning repeated friction into the smallest durable control.
- Added optional agent-readable health report guidance over validators and metrics.
- Clarified that implemented repositories should document exact runnable quality-gate commands, not template wildcards.
- Split required metrics into a minimal local baseline, with GitHub/PR metrics and scheduled trend reports as triggered modules.
- Made the review harness canonical in docs, with `.github/copilot-instructions.md` as an optional Copilot adapter.
- Strengthened URL-map privacy and freshness guidance.
- Narrowed docs-update rules to avoid low-value documentation churn.

### Control taxonomy and metrics

- Added guide/sensor and computational/inferential control taxonomy.
- Added compact harness-control inventory guidance for mature or high-churn repositories.
- Tightened decision-index and decision-router guidance once decision memory grows.
- Added task contracts for long-running, multi-agent, or handoff-heavy work.
- Expanded PR observation capture and harness metrics around missed guides, missed sensors, and missed decision routes.
- Added retirement and ablation guidance so harness controls do not become permanent stale ceremony.

### Initial bootstrap structure

- Established the core bootstrap structure: thin agent entry points, task-routed docs, decision memory, deterministic gates, provider-memory precedence, harness validation, metrics, and human review guidance.
- Added triggered modules for data contracts, repo contracts, references, path-scoped instructions, feedback logs, and harness regression evals.
