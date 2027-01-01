# Harness Engineering Bootstrap

Use this template to set up a self-maintaining, token-efficient agent harness for a repository. It is designed for Codex, Claude Code, Gemini CLI, Copilot, Cursor, Windsurf, and similar coding agents.

The harness goal is not "more docs." The goal is a repository that gives agents the right context at the right time, catches drift mechanically, grows when real context gaps appear, and improves based on measured evidence rather than feel.

HEB uses open agent-facing formats as its substrate: `AGENTS.md` for repository instructions, thin provider adapters when needed, and Agent Skills specification-aligned `SKILL.md` packages only for triggered reusable workflows. HEB is the governance layer that decides what belongs in those surfaces, when it should load, how it is validated, and when it should retire.

## Prerequisites

- An existing repository with source code
- A normal way to run tests or quality checks
- CI, or a clear path to add CI
- GitHub CLI (`gh`) available if you want GitHub PR/comment metrics

If the repository lacks tests, CI, linting, or type checks, bootstrap those basics first or include them in the harness setup.

## Instructions for the Agent

> I want you to set up a harness engineering system for this repository.
>
> Optimize for:
> - Correct context at the right time
> - Low always-on token cost
> - Cross-agent consistency
> - Mechanical enforcement over verbal reminders
> - Explicit contract memory for external data and cross-repo assumptions when triggered
> - Self-growth from repeated agent mistakes and missing context
> - Rot prevention and measurable improvement over time
>
> First inspect this repository's actual stack, layout, tests, CI, external data dependencies, cross-repo dependencies, and existing docs. Do not blindly create every optional artifact below. Use the required core, then add optional modules only when the repository has enough complexity or trigger evidence to justify them.
>
> Treat this as harness engineering: give agents a map, deterministic gates, and feedback loops. Do not create a giant instruction manual.

## How to Use This Template

This bootstrap document is intentionally more detailed than the files it creates. Do not copy it wholesale into the repository.

Use it in this order:

1. Survey the repository and produce a short, review-ready setup plan.
2. Create the required core: `AGENTS.md`, `docs/README.md`, architecture docs, decision memory, testing docs, CI/CD docs, human guide, one exact unified quality-gate command, harness validation, and a minimal local metrics baseline.
3. Add optional modules only when their trigger conditions are already present.
4. Establish a baseline so future harness changes can be measured.

Required core:

- Thin cross-agent entry point using `AGENTS.md`
- Task-routed docs
- Decision memory
- Deterministic quality gate
- Provider-memory precedence rule
- Harness validation
- Minimal local harness metrics
- Human guide

Triggered modules:

- Contract memory for external data semantics and cross-repo assumptions (`docs/data-contracts/` and `docs/repo-contracts/`)
- Internal data-store docs for repo-owned persistence formats, migrations, locks, and schemas
- References for private, version-sensitive, or repeatedly misunderstood procedures
- Path-scoped instructions for subtrees with real local policy
- Feedback log and regression evals for mature or high-iteration repos
- GitHub/PR workflow metrics and scheduled trend reports for active PR workflows
- URL-fetchable context maps for remote agents or one-shot URL bootstrap
- Agent-readable health report for mature harnesses with several validators/metrics
- Harnessify/workflow-to-control skill or guide for repeated agent friction
- Durable plan artifacts and single-agent phase separation for multi-session or review-loop-heavy bootstrap work
- Agent runtime safety docs for repositories that let agents touch real systems, secrets, user data, or autonomous jobs
- Behavioral drift sensors for long-running agents with stable behavioral anchors or repeated drift failures
- Evidence packs for source-heavy research tasks where claims need traceable support
- Fault-injection/resilience tests for production agent runtimes or brittle tool integrations
- Token-efficient code-search adapters for very large repositories where `rg` plus selective reads becomes too expensive

## Core Principles

1. **Small always-on context.** Files that every agent auto-loads must stay short and actionable. Put maps and routing instructions there, not full architecture manuals.
2. **Context is pulled, not pushed.** Agents should load the smallest relevant context at the time they need it. Classify routable surfaces by activation mode so repo owners know whether context is always-on, path/glob-scoped, description-triggered, or manual.
3. **Facts have owners and lifecycle.** Decisions, contracts, and references can be active, draft, deprecated, or superseded. Stale instructions are bugs.
4. **Memory is typed.** Keep instructions, decisions, semantic facts, data contracts, repo contracts, and episode history separate so agents do not confuse old events with current truth.
5. **Repository docs are durable authority.** Treat repository documentation as durable authority, not a task diary. Commit enduring architecture, contracts, decisions, operations, and reusable guidance; keep temporary status and task sequencing with the task.
6. **Missing context is a harness signal.** If an agent must guess, repeatedly ask, or rediscover the same fact, the harness is missing a durable context route.
7. **Procedures belong in executable tools where possible.** If a rule can be checked by a script, encode it in a script and CI, not only in prose.
8. **Self-growth must be evidence-driven.** Add harness surface only when a trigger appears: repeated confusion, external dependency, domain invariant, review miss, or measurable rot.
9. **Classify controls.** Treat every important harness artifact as a guide or sensor, and as computational or inferential. Guides steer before the agent acts; sensors observe after it acts and help it self-correct.
10. **Left-shift cheap feedback.** Run fast deterministic sensors as early as possible: local hooks, agent self-checks, CI, and scheduled audits. Reserve expensive inferential review for changes where semantic judgment is worth the cost.
11. **Every control encodes an assumption.** Record what failure mode a nontrivial control prevents, what signal proves it is useful, and when to retire or weaken it.
12. **Prefer programmatic state surfaces.** Put large, changing, or inspectable state in deterministic artifacts that agents can query, such as files, generated schemas, logs, structured traces, snapshots, or CLI outputs. Feed the model pointers and summaries before dumping raw state into context.
13. **Keep scaffolding replaceable.** Treat bespoke orchestration, tool wrappers, memory layers, and multi-agent topologies as capability-era controls. Keep the harness thin, push domain process into routable skills/docs, push repeatable execution into deterministic tools, and make every nontrivial scaffold easy to reassess when models or first-party harnesses improve.
14. **Verify semantic payoff before scaling work.** Treat issue bodies, handoff docs, and PRD prose as hypotheses. Before broad migrations or user-visible control changes, verify the central claim against running behavior, rendered output, or source that owns the display.
15. **Measure the harness.** Track token pressure, drift, CI quality, PR velocity, repeated corrections, control coverage, contract coverage, and runtime safety over time.

## Harness Layer Map

Use this ETCLOVG layer map when auditing coverage or explaining where a control belongs. It is a vocabulary adapter, not a required reorganization of the repository:

| Layer | What It Covers | Template Surfaces |
|---|---|---|
| Execution | Runtime environment, sandboxing, filesystem/network boundaries, credentials, isolation | quality gates, `docs/agent-runtime.md`, CI/CD docs |
| Tooling | Tool interfaces, MCP servers, CLI/API contracts, schemas, permissions | agent-runtime docs, repo/data contracts, validators |
| Context | Progressive disclosure, routers, docs, decisions, references, search indexes | `AGENTS.md`, `docs/README.md`, ADR index, references, evidence packs |
| Lifecycle | Plans, handoffs, orchestration, task state, retries, self-growth | task contracts, harnessify path, plans, memory model |
| Observability | Traces, logs, metrics, audit records, decision outcomes | metrics, health report, OTel spans when enabled |
| Verification | Tests, evals, review harnesses, adversarial validation, fault injection | quality gate, harness evals, review harness, chaos tests |
| Governance | Ownership, approval tiers, safety policy, lifecycle, retirement | human guide, control inventory, agent-runtime safety, decisions |

Every nontrivial control should map to at least one layer. If the map reveals a missing layer, add the smallest useful guide or sensor; do not create empty layer files.

## Activation Modes

Activation mode describes when a context surface loads; it does not change which source is authoritative. Keep `AGENTS.md` canonical for shared repo rules, and use provider-specific activation features only as thin adapters into the same routes.

| Mode | Loads When | HEB Surfaces | Guardrail |
|---|---|---|---|
| Always-on | Every agent session or review | Root `AGENTS.md`, tiny provider adapters | Keep to routes, commands, non-obvious constraints, and precedence rules |
| Path/glob | Changed or opened files match a subtree or pattern | Nested `AGENTS.md`, `.cursor/rules`, `.windsurf/rules` | Use only for real subtree policy; do not repeat global rules |
| Description-triggered | Task intent matches a reusable procedure | Agent Skills `SKILL.md`, optional module skills, review or safety workflows | Use clear descriptions and MECE trigger language so agents can pick one route |
| Manual | A human, PR, issue, router, or command explicitly asks for it | `docs/README.md`, ADR indexes, contract indexes, references, evidence packs | Link it from the router; do not expect agents to browse for it |

If two surfaces can activate for the same task, document whether they chain or which one owns the rule. If a provider requires frontmatter such as globs, descriptions, or manual invocation names, treat that syntax as adapter metadata and point back to the canonical route instead of copying policy.

## Phase 0: Repository Survey and Bootstrap Plan

If this repository has the HEB planner helper available, start with the read-only survey:

```bash
node scripts/harness-bootstrap-plan.mjs --repo <target-repo>
node scripts/harness-bootstrap-plan.mjs --repo <target-repo> --json
node scripts/harness-bootstrap-plan.mjs --repo <target-repo> --mode update --target-version v0.1.0
```

The helper is a planner, not a generator. It may emit markdown or JSON for later reuse, but it must not write target-repo files or silently accept optional modules.

For repositories that are already bootstrapped, use update mode before applying a newer template version. HEB release tags use `v<VERSION>` while `VERSION` and metadata store the numeric value. The update plan should compare the accepted local harness against the target release notes, classify each upstream change as already satisfied, applicable, intentionally rejected as bloat, deferred, or blocked by missing local trigger evidence, and name the rollback path before merge.

Before writing files, inspect:

- Existing instruction files and activation behavior: `AGENTS.md`, nested `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.github/copilot-instructions.md`, `.cursor/rules`, `.windsurf/rules`
- Existing docs: `README.md`, `docs/`, `CONTRIBUTING.md`, architecture notes, ADRs
- Build and test commands from package files, Makefiles, CI workflows, scripts, and README
- Source layout, module boundaries, generated files, migrations, deployment scripts
- CI workflows and required secrets
- Existing guides: agent instructions, Agent Skills `SKILL.md` packages such as `.agents/skills/*/SKILL.md`, task templates, examples, generated references, architecture docs, `llms.txt`, and `llms-full.txt`
- Existing sensors: tests, linters, type checks, structural checks, coverage, security scans, review bots, hooks, observability, browser checks, health reports, and runtime monitors
- External data dependencies: SQL tables, warehouses, APIs, event streams, files, schemas, models
- Cross-repository dependencies: shared packages, generated artifacts, copied logic, upstream implementations, deployment assumptions
- Agent runtime and tool-safety surface: MCP servers, autonomous jobs, write tools, credentials, network egress, approval tiers, audit logs, max runtime, and kill switches
- Observability surface: logs, traces, metrics, run IDs, trace IDs, span hierarchy, audit records, and dashboard/report destinations
- Code-search surface: whether `rg` and selective file reads are enough, or whether a generated search index would materially reduce token load
- Recent commits and PRs, if available, to infer repeated mistakes and non-obvious decisions

Then produce a short setup plan:

- Required harness files to create or update
- Optional files you recommend, with why they are worth the maintenance cost
- Data contracts or repo contracts triggered by existing dependencies
- Deterministic gates to add
- Harness controls to classify as guide/sensor and computational/inferential
- Whether remote agents need URL-fetchable context maps
- Whether skill/task routing has MECE overlap or coverage gaps
- Whether a health-report wrapper would make existing checks more actionable
- Whether agent runtime safety docs are triggered by write tools, secrets, production access, or autonomous workflows
- Whether behavioral drift sensors are justified by long-running sessions or repeated ignored guidance
- Whether source-heavy research needs evidence packs instead of ad hoc links in chat
- Whether OTel-style traces, MCP tool contracts, managed sandboxes, fault injection, adversarial validation, or code-search adapters are triggered by the repo's actual runtime and scale
- Whether migration or refactor guidance should require a user-visible semantic scope check before adding, removing, or moving controls across pages, components, or commands
- Any controls whose maintenance cost or stale assumptions look suspicious
- Any bespoke scaffolding that should have a model/tool-upgrade reassessment trigger
- Measurement script scope
- Any questions for the human where the code cannot answer safely

Default execution plans to an ignored local task-state path such as `.harness/task-state/<yyyy-mm-dd>-<slug>.md`. The planner must check the exact recommended path against the target repository by invoking Git with a structured argument array, not a shell-interpolated command. Write there only when the result is `ignored`; otherwise use an already-ignored or out-of-repository path, or deliberately add the narrow `.harness/task-state/` ignore rule. Use `docs/plans/active/<yyyy-mm-dd>-<slug>.md` only when multi-session, multi-agent, cross-PR, or handoff continuity makes repository-owned coordination durably useful; apply the retirement rule in Phase 1.

The plan header should include:

- `status`, `owner`, `created`, `updated`
- `next_action`, `validation_command`, and `stop_condition`
- `supersedes`, `superseded_by`, and a retirement or revisit rule

Accepted bootstraps should record template metadata in `docs/harness-version.json` or `.harness/harness-version.json`, including `templateVersion`, `sourceRelease`, install or update date, accepted changes, rejected or deferred release changes, validation evidence, and rollback notes when updating an existing bootstrap. Update the metadata only after the bootstrap or update PR passes validation. Rollback should be a normal PR revert plus restoration of the previous metadata and validation evidence.

Each execution turn should run this preflight:

1. Reload the active plan instead of trusting chat memory.
2. Verify repo drift against the files, commands, or issues the plan depends on.
3. Check the latest user request for changed scope.
4. Continue only from the next unchecked action.
5. Append a compact progress-log row before handing off or stopping.

Even when one model does the whole job, keep phase roles separate: planner, executor, reviewer, and closer. A plan is not ready for implementation until a fresh reviewer can see required core, triggered modules, explicitly rejected modules, smaller-control rationale, validation steps, open questions, and the stop condition without asking the human to become the memory bus.

Proceed after the plan is accepted, unless the human explicitly asked you to implement without a plan gate.

## Phase 1: Required Knowledge Base

Create or update `docs/` as the version-controlled, agent-agnostic knowledge base.

Commit material that should remain correct and useful after the current issue or rollout closes: current architecture, contracts, decisions and rationale, operational and recovery procedures, and reusable guidance. Keep implementation sequencing, migration status, temporary inventories, discovery notes, and one-time checklists in the issue or PR, or in ignored task state. If a document mixes durable truth with episode history, split it. A checked-in execution plan is the bounded exception described below and must have an explicit retirement rule.

### `docs/README.md` - Start Here and Task Router

Keep this as a map, not a manual. Target under 120 lines for ordinary repositories.

Include:

- What the project is and what problem it solves
- Quick start commands: install, run, test, quality gate
- Documentation map with "when to read" guidance
- Task router: "If the task is X, read Y first"
- Compact route, module, or package inventory only if it helps orientation
- Key external dependencies and services
- Links to deeper docs

Avoid:

- Full directory dumps
- Duplicating architecture details from `docs/architecture.md`
- Long explanations agents can discover from code
- Instructions to read the entire docs tree by default

Example task router:

```markdown
| Task | Read First |
|------|------------|
| Architecture change | `docs/architecture.md`, decision memory |
| CI or release change | `docs/ci-cd.md`, pinning ADR |
| Test change | `docs/testing.md` |
| External SQL/data change | `docs/data-contracts/INDEX.md`, relevant contract |
| Cross-repo dependency change | `docs/repo-contracts/INDEX.md`, relevant contract |
| Established-pattern change | decision index/router, then relevant active decision |
| Domain behavior change | relevant domain doc or glossary |
| Large multi-step work | active execution plan, then task docs |
```

### `docs/architecture.md` - System Shape

Include:

- Module or package boundaries
- The owning module for each domain's rules and authoritative data
- Allowed dependency directions
- Data flow and request flow
- Key abstractions and where they live
- Non-obvious runtime behavior: caching, auth, background jobs, migrations, generated code
- Any architecture rules enforced by tooling

### Decision Memory: `docs/decisions.md` or `docs/adr/`

Use one of these based on repo size:

- Small repo or fewer than about 10 active decisions: use `docs/decisions.md`.
- Larger repo, monorepo, or many decisions: use `docs/adr/INDEX.md` plus one ADR file per decision.

Decision memory must be routable. Do not create a long archive that agents must read from top to bottom. Keep a compact index at the top of `docs/decisions.md`, or in `docs/adr/INDEX.md` once decisions are split. It should let an agent answer: "Which active decisions apply to this task or file path?"

Recommended index columns:

| Column | Purpose |
|---|---|
| ID | Stable decision ID |
| Status | `Proposed`, `Active`, `Deprecated`, or `Superseded` |
| Area | Short domain, such as caching, auth, SQL, UI, CI |
| Applies To | File paths, path globs, modules, tables, services, or commands |
| Read When | Trigger phrase for when an agent should open the decision |
| Rule | One-sentence operational rule |
| Detail | Link to full ADR body, or section anchor if using one file |

Example:

```markdown
| ID | Status | Area | Applies To | Read When | Rule | Detail |
|---|---|---|---|---|---|---|
| D14 | Active | HTML safety | `components/*table*`, `components/*chart*` | using `ui.html(... sanitize=False)` | Escape every interpolated value server-side. | [D14](adr/D14-html-safety.md) |
| D25 | Active | Caching | `services/data_service.py`, `services/disk_cache.py` | changing cache keys, invalidation, or Databricks fetches | Preserve the L1/L2/L3 cache contract and documented invalidation semantics. | [D25](adr/D25-disk-cache.md) |
```

Full decision bodies may be verbose, but the index must stay compact. Agents should read the index first, then open only the matching decisions unless the task explicitly asks for a full decision audit. File names should match the repository's decision ID convention, including any padding width, such as `ADR-026-thin-agent-entry-points.md` for three-digit ADR IDs or `D14-html-safety.md` for short decision IDs.

For larger or higher-churn decision memory, splitting is the default implementation. Split `docs/decisions.md` into `docs/adr/INDEX.md` plus one file per decision when any of these are true:

- Active-decision count exceeds about 25.
- `docs/decisions.md` exceeds about 700-1000 lines.
- `docs/decisions.md` exceeds about 300-500 lines and decisions are no longer easy to scan.
- Multiple areas or teams contribute decisions.
- Agents or reviewers repeatedly miss relevant decisions.
- Decision bodies need long rationale, alternatives, or incident history.

At or above these thresholds, choose one outcome before declaring the bootstrap complete:

1. Split ADR bodies into `docs/adr/<id>-<slug>.md` files, or another documented stable naming pattern, and keep `docs/adr/INDEX.md` as the authoritative first-read surface.
2. Defer splitting as an accepted temporary harness gap, with a reason, owner or follow-up, and a compact index/router still added in the same bootstrap.

When splitting from `docs/decisions.md` to `docs/adr/`, keep `docs/decisions.md` as a short redirect shim to `docs/adr/INDEX.md` if existing PRs, docs, memories, or external links may still point at it. Delete the old file only after the split PR records a link inventory, such as repo search plus any docs link checker, confirming it is no longer a useful route.

Each decision must include:

- Stable ID: `ADR-0001` or `D1`
- Title
- Status: `Proposed`, `Active`, `Deprecated`, or `Superseded`
- Date
- Scope
- Area
- Applies To
- Read When
- Decision
- Why
- Trade-offs and rejected alternatives
- Consequences
- Guard: what stops a violation (below)
- Owner approval: the owner's words, when the rule or its guard was loosened
- `Supersedes` / `Superseded by`, when relevant

Active decisions are current truth. Deprecated or superseded decisions are preserved for history but must not drive new code or review comments.

#### Guard: what holds a decision

Every active decision says what stops a violation:

```markdown
Guard: `checks/worker.test.mjs#rejects a query outside the worker` runs as `node --test checks/*.test.mjs` in `.github/workflows/ci.yml`, blocks merge as `test`; seen failing on a query opened on the main thread
Guard: review only: tone needs a reader; does the text match the style examples?
Guard: open: the second platform still reads on the main thread, issue 41
Owner approval: 2026-03-02, planning call: "ship the first platform, the second one follows"
```

- **First ask whether the rule still holds.** Restate or retire an overtaken rule. Do not build a check for it.
- **A named check** exists, runs with exactly that command, and ends at whoever refuses: `blocks merge as` a status that the host requires, or `blocks release`. Choose it from the [sensor table](#architecture-enforcement).
- **Make the bad case itself a test** that runs in the same required command, and name it: `file#rejects ...`. A guard that stops refusing then turns red by itself. Where that is impossible, put the bad case in place once, run the gate's own command, and see it fail for that reason; see what counts as proof under [`docs/testing.md`](#docstestingmd---test-strategy).
- **`review only`** says why no check can decide, and gives the question the reviewer asks. "Hard to test" is not a reason. Never invent a check to fill the line.
- **One line per platform or path that the rule covers.** A check that ran on one platform says nothing about another. A part without a check gets an `open` line with its issue. The order behind it is not done until a guard that names the same issue replaces that line.
- **Loosening is the owner's decision.** This covers the rule, its guard, the check itself and the debt list. Quote the owner's words with date and place.

Each field stands on one line. A record lives in `docs/decisions.md` or in a folder named `adr` or `decisions`, has one unique ID, and keeps that ID when it moves. The index lists it under the same ID and status.

Run `node scripts/harness-doctor.mjs --decision-gate <base ref>` in the quality gate, as a required status, from the first day. It needs the history of the base branch, and in CI the merge result. Take the base from the CI event. On GitHub, add `--required-on <branch>`: it asks whether the named statuses are required. On another host, show once that a change with a red status cannot merge. An existing repo lists the IDs of its unguarded decisions once in `docs/decision-guard-debt.txt`. That list can only get shorter, and a new or changed decision cannot use it.

The gate fails when a named file, test name or command is not there, when the command's step or job has the literal `if: false` or `continue-on-error: true`, and when the named test is marked as skipped on its own line. In an index it fails on a row or link without a record, a row that links to another record, an ID used twice, and a status that differs. Everything else is declared, not proven: wrappers, other conditions, release steps, and a record that the index leaves out. GitHub counts a skipped job as passed, so do not put a condition on a required job. These questions stay with a reviewer:

- Does the guard fit the rule, on every platform and path it covers?
- Did the rule, or the check behind an unchanged guard, get looser?
- Does the change touch the gate itself: its workflow, the doctor or their tests? Changes to the gate itself need the owner's look, because a switched-off job cannot report itself.
- Did the owner really say the quoted words? An agent can type them. A repo that merges through its own script lets the script refuse a change to decisions or their checks unless the owner's words are given at merge.

A rule in an instruction file becomes a decision, cited by its ID, when a violation can lose or expose data, cost money, break a release or make the product slow. Leave other rules there as guidance, and do not call them enforced.

For repos with many active or verbose decisions, add `scripts/decision-router.sh`, `scripts/decision-router.py`, or `scripts/decision-router.mjs`.

The router should accept changed files, task labels, or both, and print relevant active decisions:

```bash
./scripts/decision-router.py --files services/data_service.py components/activity_table_html.py
./scripts/decision-router.py --task "change Databricks cache behavior"
```

The router can be simple. A path-glob and keyword match over the decision index is enough at first. Prefer deterministic routing over vector search for PR-time checks.

Expected output:

```text
Relevant active decisions:
- D14 HTML safety: components/*table*, components/*chart*
- D22 Databricks wrapper: services/data_service.py
- D25 Disk cache: services/data_service.py, services/disk_cache.py
```

Use the router in PR checks or job summaries when changed files intersect decision-covered paths. This catches missing decision context without requiring agents to read every decision.

The router should be checked for MECE quality:

- Mutually exclusive: one changed path or task should not route to multiple conflicting decisions unless chaining is intentional and documented.
- Collectively exhaustive: common task types should not fall through with no relevant route when active decisions clearly apply.
- Exceptions are allowed when a task genuinely crosses domains, but the output should make the relationship clear.

At bootstrap time, require at least a manual MECE note or validator warning when routed decisions, docs, or skills already exist. The harness validator should eventually check:

- Every active decision has `Area`, `Applies To`, and `Read When` routing fields or appears in the compact decision index.
- Router output excludes deprecated and superseded decisions.
- Review rules cite only active decisions.
- `harness:miss-decision-route` markers are counted so router gaps become measurable.

### `docs/testing.md` - Test Strategy

Include:

- Test commands
- What to test and what not to test
- Mocking and fixture boundaries
- Slow or external tests
- Current coverage map if useful and mechanically maintainable
- What counts as proof when an agent checks its own change

A check proves something only if it could have failed. For UI, CLI, and data changes, run the change against a fixture with known contents and assert what appears; a screen that opens or a command that exits `0` can still be empty. Make a check that selected or inspected zero items report that instead of passing. Drop this wording once the repo's own checks enforce it.

When a change claims a speed, cost, or quality improvement, first compare the unchanged version against itself to measure the noise, then run both versions several times, alternating, under the same conditions; five runs each is a reasonable start, and a deterministic count such as bytes or queries needs only one. Report an improvement only when the repeated results do not overlap and the gap exceeds that noise; otherwise report no measurable difference. Show what was completed beside the number, so skipped work cannot look like a gain. Skip this for changes that make no such claim.

For high-risk, reusable, or repeatedly corrected implementation-time decision surfaces, include the model before treating the work as review-ready. A decision surface is code or harness logic that classifies, parses, routes, migrates, authorizes, plans, or decides whether an action is safe. Examples include command classifiers, CI parsers, package-manager wrappers, migration planners, permission gates, resolvers, and release/update planners. For small one-off helpers, a focused local test can be enough. Promote to a compact fixture or regression matrix when the surface is safety-relevant, reused, cross-tool, or has produced same-family review findings; name false-safe and false-blocking outcomes, validate the input families the surface claims to handle, and revisit the matrix if it becomes noisy or no longer covers active behavior.

### `docs/ci-cd.md` - Automation and Release

Include:

- CI jobs and what they check
- Required secrets and environment variables
- Deployment flow
- Release or tagging rules
- Which checks are authoritative before merge

### `docs/human-guide.md` - Human Role

Include:

- What the harness handles automatically
- A compact control inventory: each important guide or sensor, whether it is computational or inferential, when it runs, and what failure mode it prevents
- Local coding-agent tool assumptions, including generated files, configs, hooks, file watchers, containers, or local daemons that can consume agent-written files when agent-runtime safety docs are not triggered
- When humans should intervene
- How to review agent PRs
- How to add or revise decisions
- How to report a repeated agent mistake so the harness improves
- How to run a periodic harness audit

Recommended control inventory columns:

| Control | Direction | Execution | Lifecycle | Failure mode prevented | Owner / source |
|---|---|---|---|---|---|
| `AGENTS.md` | Guide | Inferential | Session start | Wrong context loading and broad doc scans | `AGENTS.md` |
| `npm run lint` | Sensor | Computational | Local + CI | Style and architecture drift | `eslint.config.*` |
| Review harness / PR bot | Sensor | Inferential | PR review | Semantic regressions and missed harness updates | `docs/review-harness.md` or `docs/human-guide.md` |

Direction values: `Guide`, `Sensor`, or `Guide + Sensor`.
Execution values: `Computational`, `Inferential`, or `Hybrid`.
Lifecycle values should be concrete: session start, pre-commit, pre-push, local gate, PR CI, scheduled audit, runtime, or release.

For nontrivial controls, document the assumption behind the control and the retirement signal. Example:

```markdown
Assumption: Agents frequently miss layer-boundary rules from prose alone.
Control: ESLint `no-restricted-imports` layer rules.
Signal: Layer violations are caught locally/CI with actionable errors.
Retire or weaken when: The architecture changes and a replacement structural check exists.
```

## Phase 2: Optional Context Modules Triggered by Evidence

Do not create empty optional systems. Install trigger rules so future agents know when optional modules become required.

Default to zero optional modules. Optional modules are admitted only when they pass this test:

- Trigger evidence: a current repo fact, repeated miss, safety risk, token-cost problem, or runtime/tool complexity already exists.
- Failure mode: the module prevents a specific mistake, drift pattern, safety issue, or repeated human correction.
- Smaller-control check: a smaller doc section, ADR entry, script check, PR-template prompt, or route update is not enough.
- Progressive-disclosure route: agents can find the module only when needed; it does not become broad always-on context.
- Validation signal: a sensor, metric, marker, review checklist, or explicit audit step can show whether it helps; do not create a new sensor just to satisfy this item.
- Retirement or revisit rule: the module has an owner and source of truth plus a condition for weakening, deleting, or revisiting it.

If any item is missing, do not add the module yet. Record the trigger rule or follow-up marker instead. If several modules are triggered at once, prioritize the one or two that reduce the highest-risk repeated failure or largest token waste, and record the rest as follow-up.

Contract memory is a signature optional module, not a default directory. Use data contracts when agents need external data semantics; use repo contracts when correctness depends on another repository or system. Route example drafting through the contract-memory skill or equivalent compact examples. Otherwise record the trigger rule and reject empty contract scaffolding.

### `docs/references/`

Use for private, version-sensitive, repeatedly misunderstood, or task-oriented references.

Good contents:

- Non-obvious implementation procedures
- Private API behavior
- Version-specific library behavior
- Domain logic that agents repeatedly need
- Common failure modes and correct patterns

Each file should be small, focused, indexed, and explicit about when to read it.

Do not mirror public docs that agents can cheaply and reliably fetch when needed.

If the repository already has a convention such as `docs/llm-references/`, use that existing name. Otherwise prefer `docs/references/` to avoid making the docs feel agent-only when the content is useful to humans too.

### `llms.txt` and `llms-full.txt`

Use only when agents may need to orient from a URL before cloning the repo, or when the repo is frequently inspected by browser-based agents, ChatGPT, Copilot, remote code-review agents, or other tools that benefit from a single raw fetch. Do not create URL-fetchable maps for private or sensitive context unless the repo owner explicitly accepts the exposure and access model.

Purpose:

A URL-fetchable context map is an adapter for remote agents. It is not a replacement for `AGENTS.md` or the repo docs. It points external agents at the same canonical sources a local agent would read.

Recommended files:

```text
llms.txt       # compact context map and raw links
llms-full.txt  # optional one-fetch bundle with the map plus core docs inlined
```

Before adding URL maps, verify:

- The mapped context is safe for the intended audience and does not expose private data, secrets, customer details, or sensitive internal semantics.
- Links are generated for the intended repository URL, branch, or immutable ref.
- Private docs are omitted, summarized safely, or clearly gated behind authenticated access.
- The generation command is documented so stale maps can be detected and rebuilt.

`llms.txt` should include:

- One-paragraph project summary
- Raw links to `AGENTS.md`, `docs/README.md`, decision index, contract indexes, review harness, and install/run docs
- Read order for common tasks
- Trust boundary and privacy warning when relevant
- Regeneration command if links depend on repository URL or branch

`llms-full.txt` is optional and should be generated, not hand-maintained. Include only stable core docs that help a remote agent start correctly. Do not inline long ADR archives, generated schemas, private data contracts, or anything likely to rot quickly.

Validation should check that URL maps point to existing files, exclude disallowed private/sensitive paths, and are regenerated when the repository URL, branch/ref, or core context map changes.

### `docs/task-contracts/` or `docs/exec-plans/`

Use only for long-running, multi-agent, or handoff-heavy work where a short prompt is not enough to preserve intent. This module does not define the behavior of provider-native compaction, summarization, or memory; it defines repository-visible session state and expects runtime-provided continuity to be preferred over hand-rolled persistence where available.

Provider-native context management now exists on major runtimes (for example OpenAI's `/responses/compact` and persisted reasoning, Anthropic's compaction support in long-running harnesses). Prefer it for session-state continuity where available, and keep this module's repo-visible contracts for what provider state cannot carry: durable intent, acceptance criteria, cross-agent handoffs, and audit trail. Do not hand-roll session persistence that the runtime already provides unless the repo needs portability across providers.

Purpose:

Task contracts make large work testable before implementation starts. They are especially useful when one agent plans, another implements, and a third reviews or evaluates.

Trigger conditions:

- The work spans multiple sessions, agents, branches, or PRs
- The task has ambiguous product behavior or UX acceptance criteria
- The task has multiple independently testable slices
- A previous long-running task drifted away from the user's actual goal
- Humans need to approve behavior before implementation details are chosen

Each task contract should include:

- Goal and non-goals
- Owner, branch, issue or PR links, and the last validated commit or artifact
- User-visible acceptance criteria
- Architecture and contract constraints already known
- Sprint or slice boundaries, if useful
- Testable behaviors and verification commands for each slice
- Handoff state: current status, open questions, known failures, blocked assumptions, and next action
- Resume preflight: reload the contract, compare repo/issue/PR drift, check the latest user request, and continue only from the next unchecked action
- Closeout note: what changed, what was validated, what remains, and whether any repeated miss should be promoted into durable memory
- Retirement rule: delete, archive, or convert durable lessons into docs/ADRs/contracts after the work lands

Do not turn every task into a checked-in plan. For short work, an agent's session-local plan is enough. Checked-in task contracts are for work where durable coordination is worth the maintenance cost.

Compact handoff template:

```markdown
Status:
Current branch / PR:
Last validated:
Known failures or blocked assumptions:
Next action:
Validation command:
Closeout / promotion candidate:
```

### `docs/evidence-packs/` or `docs/research/`

Use only for source-heavy research, policy, compliance, legal, competitive, technical-decision, or external-reference tasks where agents repeatedly need to assemble claims from many sources and preserve why a conclusion was reached.

Purpose:

Evidence packs keep research context traceable without dumping every source into always-on docs. They are useful when a later agent must distinguish supported claims, open gaps, contradictions, and source freshness.

Do not create this for ordinary coding work, small documentation updates, or one-off web lookups whose sources are already cited in a PR or ADR.

Each evidence pack should include:

- Research question and decision it supports
- Claim list, each linked to source-backed evidence
- Evidence nodes: source URL or repo path, date accessed, short summary, confidence, and relevant quote or line pointer when allowed
- Contradictions, missing evidence, and unresolved questions
- Freshness risk: which facts are likely to drift
- Synthesis: what should change in the repo, if anything
- Retirement rule: convert durable decisions into ADRs/docs/contracts, then archive or delete the evidence pack

For broad research, prefer a navigator/searcher split as a workflow pattern, not a permanent multi-agent framework: one agent owns the evidence graph and gap list, while independent searches fill specific missing evidence.

### Code Search Adapters

Use only when repository scale, generated code, polyglot structure, or repeated agent token waste makes plain `rg` plus selective file reads insufficient.

Purpose:

A code-search adapter gives agents a low-token way to find relevant files, symbols, and examples before reading source. It is a retrieval surface, not a replacement for deterministic tests, type checks, or direct code inspection before editing.

Trigger conditions:

- Agents repeatedly open large files or many irrelevant files before finding the right implementation.
- `rg` finds too many lexical matches, or important matches require semantic/symbol search.
- The repo is a monorepo, has many generated files, or has multiple implementations with similar names.
- Token-pressure metrics show code discovery is a meaningful cost.

Guidelines:

- Keep `rg` as the default first tool for exact text, filenames, and identifiers.
- Add an indexed search adapter only when it has a documented build/update command, ignored paths, freshness check, and fallback behavior.
- Prefer hybrid lexical plus semantic retrieval for natural-language questions; prefer exact search for symbols, IDs, generated artifacts, and migration names.
- Validate that the adapter reduces tokens or wall time on a small fixed task set before adding it to normal agent instructions.
- Treat packages such as Semble as optional adapters, not required infrastructure.

### `docs/agent-runtime.md` or `docs/agent-runtime-safety.md`

Create when this repository ships, configures, or operates agents, MCP servers, tool-calling workflows, scheduled automations, or low-code/no-code agent flows that can act outside a local development sandbox.

Purpose:

Agent runtime docs describe the production constraint surface around agents. They make permissions, credentials, approvals, observability, retries, and intervention paths explicit so safety is enforced by configuration and tooling rather than prompt-only reminders.

Do not create this for a repository that only uses coding agents locally with ordinary development tools and no durable external access. Capture ordinary review expectations and local tool usage in `docs/human-guide.md` instead.

Trigger conditions:

- An agent can mutate external state: deploy, merge, send messages, update tickets, write databases, change cloud resources, or call paid APIs.
- An agent can read sensitive data: user data, secrets, production logs, customer files, private documents, or authenticated browser sessions.
- MCP servers, browser agents, scheduled scouts, background agents, hooks, plugins, or CI jobs run with shared credentials.
- The workflow runs for long periods or without continuous human supervision.
- Prompt injection, tool-output injection, data exfiltration, runaway cost, or duplicate writes would matter.
- Research, training, evaluation, staging, or production harnesses reuse tools or credentials in ways that could blur safety assumptions.

Each agent-runtime doc should include:

- Metadata block and owner
- Runtime scope: which agents, jobs, tools, MCP servers, environments, and entry points it covers
- Tool inventory: tool name, capability, environment, owner, credential source, read/write scope, network scope, and whether it is enabled by default
- Tool contract model: MCP, OpenAPI, JSON Schema, typed SDK, CLI help, or another explicit schema; include versioning, compatibility, and schema-drift validation
- MCP tool-surface drift (when MCP is used): treat MCP server capability/scope broadening (new tools or expanded data access) as an execution-surface change requiring re-approval.
- MCP transport boundary (when MCP is used): if the client launches STDIO servers from local config, treat config and server registration/install changes (including STDIO command entries) as execution-surface changes; require explicit command/args allowlists (no shell), and run servers with least privilege in a sandbox where practical
- Security baseline: OWASP Agentic Application risks or the repository's internal equivalent, mapped to concrete controls
- Permission model: deny-by-default stance, allowlist, scoped tokens/RBAC, network egress rules, and approval tiers for writes
- Pre-action authorization: for high-impact tools such as deploys, deletes, data exports, permission changes, spending actions, and other irreversible writes, evaluate the allow/deny decision through a deterministic policy or explicit confirmation path outside the model's conversational judgment; fail closed when required policy context or approval is missing, and audit allow/deny decisions
- Sandbox model: workspace boundaries, external read/write restrictions, host-side components or local daemons that can act on agent-written files, whether hooks/MCP initialization/plugins are sandboxed, and whether stronger isolation such as managed sandboxes, microVMs, containers, VMs, or remote execution environments is required
- Secret model: no ambient host credentials by default; explicit task-scoped secret injection or a credential broker for short-lived credentials where practical
- Action safety: idempotency expectations, retry policy, rate and cost budgets, maximum runtime, duplicate-write prevention, rollback path, kill switch, and escalation route
- Input/output safety: handling for untrusted tool output, prompt injection, tool poisoning, memory poisoning, secret redaction, data retention, and user-visible output review
- Observability: run IDs, trace IDs, audit logs, command logs, traces, screenshots/videos when useful, intervention records, and how to replay or reproduce a run where practical
- OTel guidance when enabled: represent a session or task as a root span; use child spans for planning, model calls, tool calls, MCP requests, tests, retries, human approvals, and handoffs; include attributes for model, tool, route, decision/contract IDs, token/cost estimates, status, and failure category; prefer OTel GenAI semantic conventions (`gen_ai.*`) where supported, record the emitted semconv version, and document any stability opt-in or version change as a compatibility decision (for example, `OTEL_SEMCONV_STABILITY_OPT_IN=gen_ai_latest_experimental`)
- Environment split: how production, staging/evaluation, and research/training harnesses differ; what must never be copied from one to another without review
- Verification: exact checks, dashboards, or manual review steps that prove the boundary still works

Required `AGENTS.md` rule when an agent runtime exists:

```markdown
## Agent Runtime Safety

Before changing agent tools, MCP servers, autonomous jobs, credentials, network access, approval tiers, retries, or runtime limits:

1. Read `docs/agent-runtime.md` or `docs/agent-runtime-safety.md`.
2. Keep safety in tool configuration, scoped credentials, checks, or CI where possible; do not rely on prompt text alone.
3. Do not broaden write access, credential scope, network egress, runtime duration, or autonomous behavior without an active decision or explicit human approval.
4. If research/eval tools and production tools differ, preserve the documented boundary and update verification if it changes.
```

### `docs/behavioral-anchors.md`

Use only when long-running agents repeatedly drift from stable behavioral constraints, such as ignoring verification rules, fabricating prior agreement, skipping required escalation, broadening scope, or repeating a known unsafe workflow.

Purpose:

Behavioral anchors make repeated agent-behavior failures observable without making root instructions larger. They can be checked by a lightweight sensor that compares the current task or trace against positive and negative anchors, then emits an advisory warning, context injection, or review marker.

Trigger conditions:

- Long sessions or autonomous runs repeatedly ignore stable project behavior rules.
- Provider memory retrieves the right fact but the agent still fails to act on it.
- Humans repeatedly write the same behavioral correction in PRs or task threads.
- A safety or runtime boundary depends on agents honoring a small set of explicit behavioral constraints.

Each anchor set should include:

- Positive anchors: short, task-shaped examples of desired behavior
- Negative anchors: short, task-shaped examples of known failure modes
- Scope: tools, paths, tasks, or agents where the anchors apply
- Scoring method and threshold, if automated
- Action when triggered: inject context, request review, block only after a low-noise trial, or open a harness issue
- False-positive review process, latency/cost budget, and owner

Do not use behavioral anchors as generic personality tuning. Keep them tied to repeated, measurable failures and retire them if they stop adding signal.

### Agent Runtime Fault Injection

Use only for production agent runtimes, high-risk MCP/tool integrations, or repeated incidents where normal tests miss tool failures.

Purpose:

Fault injection tests whether the harness fails safely when tools and external systems behave badly. It should live near runtime/eval checks, not in always-on instructions.

Trigger conditions:

- Tools time out, rate-limit, return malformed payloads, change schemas, or produce partial results.
- Agent retries have caused duplicate writes, cost spirals, or confusing user-visible output.
- Tool-output prompt injection, schema drift, or degraded upstream services would create safety or correctness risk.
- A production agent runtime needs release confidence beyond ordinary unit and integration tests.

Start with a tiny fault profile set:

- `SchemaDrift`: missing, renamed, extra, or type-shifted fields
- `TimeoutFault`: slow, hanging, cancelled, or rate-limited tool calls
- `MalformedResponseFault`: invalid JSON, truncated output, wrong encoding, or contradictory fields
- `CostSpiralFault`: repeated retries, unexpectedly large outputs, or runaway planning loops
- `ToolPoisoningFault`: hostile instructions or misleading claims embedded in tool output

Run fault injection in a sandbox with fake credentials and explicit cost caps. Promote it to CI only after the tests are deterministic enough to be low-noise. Tools such as `agentfuzz` can be adapters for this module, but do not make a specific package mandatory.

### `docs/internal-data-stores.md` or `docs/internal-data-stores/`

Create when the repository owns persistent local or internal data formats whose correctness matters, such as JSON stores, SQLite databases, cache directories, lockfiles, generated indexes, migrations, or user-editable files that the application reads back.

Purpose:

Internal data-store docs define repo-owned persistence semantics. They prevent agents from guessing schema versions, migration behavior, lockfile safety, atomic-write contracts, cleanup scope, or compatibility expectations.

Default to one consolidated `docs/internal-data-stores.md` file for small repos or a small number of stores. Split to `docs/internal-data-stores/INDEX.md` plus per-store files only when the consolidated file becomes hard to route. In either shape, keep one authoritative index or route so agents can identify the relevant store without reading every store contract.

Trigger conditions:

- The repo persists user data or durable state outside a normal external database
- A file format, cache layout, migration, lockfile, or cleanup rule is not obvious from code
- A PR changes schema versioning, atomic-write behavior, lock paths, retention, migration, or destructive cleanup scope
- Tests or reviews repeatedly explain internal persistence semantics
- The store is not external enough for `docs/data-contracts/`, but is load-bearing for correctness

Each internal data-store entry or split-out doc should include:

- Metadata block and freshness review interval
- Store path or location rules
- Schema/version fields and migration expectations
- Atomic write, locking, concurrency, and sync assumptions
- Cleanup/uninstall safety boundaries
- How to inspect, validate, or repair the store
- Tests or validators that protect the contract

Add these docs to freshness metadata checks once they become load-bearing, such as the repo's docs-with-metadata allowlist or other freshness-validator input. Do not create internal data-store docs for simple ephemeral cache directories with no compatibility or safety contract.

### `docs/data-contracts/`

Create when the repository interacts with external data systems such as databases, warehouses, APIs, event streams, model outputs, or files whose schema and semantics are not fully defined in this repo.

Structure:

```text
docs/data-contracts/
  INDEX.md
  <domain-or-table>.md
  generated/ (optional)
```

Purpose:

Data contracts define the semantic meaning of external data, not just structure. They prevent agents from guessing schema behavior, misinterpreting columns, writing unsafe SQL, or treating column names as sufficient business meaning.

Trigger conditions:

- The repo writes SQL against external tables
- The repo reads from Databricks, a warehouse, production database, analytics database, event stream, external API, or shared dataset
- A PR introduces a new table, view, schema, event, API, model output, or external data source
- A table or field meaning is not obvious from code
- Agents or humans repeatedly explain column meanings, enum semantics, joins, filters, or business rules
- A query depends on domain concepts that are not defined in the repo
- A previous agent made an incorrect data assumption

Each data contract should include:

- Metadata block
- When to read this document
- Source of truth: catalog/schema/table, API, event name, dataset path, or owner
- Critical column meanings and enums
- Common joins or usage patterns
- Known pitfalls or common misunderstandings
- How to inspect or validate the live schema
- Generated schema link, if available

Guidelines:

- Do not duplicate full schemas inline.
- Prefer generated artifacts for full structure.
- Focus human-written text on semantics and correctness.
- Keep each file small enough that an agent can load it only when needed.
- Separate stable meaning from generated structure.

Generated artifacts should be machine-maintained:

```text
docs/data-contracts/generated/
  <table>.schema.json
```

Required `AGENTS.md` rule when data contracts exist:

```markdown
## External Data and SQL

Before writing SQL or changing code that depends on external data:

1. Read `docs/data-contracts/INDEX.md`.
2. Open the relevant table/domain contract.
3. Use documented joins, filters, and semantics.
4. If no contract exists for the data source, create one or flag the gap before relying on assumptions.

Do not infer business meaning from column names alone.
```

### `docs/repo-contracts/`

Create when the repository depends on other repositories for logic, data, generated artifacts, APIs, shared types, models, deployment behavior, or domain assumptions.

Structure:

```text
docs/repo-contracts/
  INDEX.md
  <repo-or-system>.md
```

Purpose:

Repo contracts define what this repository assumes about other repositories. They prevent agents from reimplementing upstream logic, missing critical dependencies, treating copied behavior as the source of truth, or forgetting that another repo owns part of the behavior.

Trigger conditions:

- This repo depends on behavior implemented in another repo
- A PR introduces a dependency on another repo, service, package, generated artifact, model, API, or deployment pipeline
- An agent needs to inspect another repo to understand correct behavior
- Logic is copied, mirrored, derived from, or expected to stay compatible with another repo
- The source of truth for behavior is outside this repo
- Cross-repo assumptions would cause bugs if they changed silently
- A previous agent duplicated or misunderstood upstream behavior

Each repo contract should include:

- Metadata block
- Why the external repo/system matters
- What functionality, data, artifacts, or behavior is relied on
- Where to look: repo plus key files, docs, APIs, or generated artifacts
- Contract assumptions: what is safe to rely on
- How to validate behavior
- Common pitfalls

Guidelines:

- Link to source-of-truth code instead of duplicating logic.
- Capture only critical assumptions.
- Keep documents small and focused.
- Prefer stable interfaces over implementation details.
- Treat stale repo contracts as risk signals, not permanent truth.

Required `AGENTS.md` rule when repo contracts exist:

```markdown
## Cross-Repository Dependencies

Before changing code that depends on another repository or external system:

1. Read `docs/repo-contracts/INDEX.md`.
2. Open the relevant repo/system contract.
3. Prefer the upstream interface or source of truth over duplicating behavior.
4. If no contract exists for the dependency, create one or flag the gap before relying on assumptions.

Do not reimplement upstream behavior unless the contract explains why that is intentional.
```

### `docs/QUALITY_SCORE.md`

Use only for multi-domain or high-churn repos where agents need to know which areas are reliable examples and which areas contain tech debt.

Do not create this for small repos where it will become a stale opinion file.

## Phase 3: Durable Metadata

For durable docs whose content can rot, add lightweight frontmatter. Do not add metadata to tiny stable index files unless it helps.

Recommended fields:

```markdown
---
owner: platform
last_reviewed: 2026-04-24
status: active
scope: "CI, release, and deployment"
used_when: "changing workflows, release scripts, secrets, or deployment"
source_of_truth: "docs/ci-cd.md"
verification: "scripts/validate-harness.py"
supersedes:
superseded_by:
---
```

Rules:

- If a document is superseded, mark it clearly and point to the replacement.
- If the source of truth is outside the repo, link or name it.
- If verification is manual, state the manual procedure.
- If ownership is unknown, write `unknown` rather than omitting the field.
- Prefer approximate but honest metadata over hidden uncertainty.
- The harness validator should flag stale required docs after the repo's chosen review interval.

Metadata exists to reduce context rot. It should not become a bureaucracy.

## Phase 4: Agent Entry Points

Create one canonical shared instruction source and thin wrappers for tools that need their own filenames or activation metadata.

### `AGENTS.md` - Canonical Shared Entry Point

Commit `AGENTS.md` at the repository root.

Use the open `AGENTS.md` format: plain Markdown, no required frontmatter, and headings chosen for the repository's needs. Put shared repository guidance here as the always-on source, then use nested `AGENTS.md` files only when a subtree has real path/glob policy. If a tool supports provider-specific files, keep those files as adapters that point back to `AGENTS.md`.

Target 60-90 lines. It may be longer only if the repo has a strong reason, but keep it well below tool instruction-size limits.

Include:

- Start-here pointer to `docs/README.md`
- Exact install, run, test, and quality-gate commands
- Non-obvious constraints agents routinely get wrong
- Context routing table: "If working on X, read Y first"
- Condense the opening rules, **Before implementation**, and **Where code goes** from [Simple architecture](references/simple-architecture.md) into a short always-on default. State the ordinary path, find the owner of each changed rule and fact, and check the smallest complete design with a real example before implementing. Keep rules and data with their domain owner and use that owner's supported operations from other modules. Keep **Complexity budget** and **Review** in the repo's task-routed guidance for structural changes.
- Missing-context rule
- Provider-memory precedence rule
- Harness self-growth trigger rules
- Harness maintenance rules
- Reviewer section pointing to the canonical review harness, such as `docs/review-harness.md` or the review section of `docs/human-guide.md`; tool-specific adapters may point back to it
- Instruction not to duplicate project/domain knowledge in `AGENTS.md`; put it in `docs/`

Do not include:

- Full architecture explanations
- Long style guides
- Generic advice such as "write clean code"
- Task-specific plans
- Historical notes that do not affect current work

Keep stable content first and volatile task-specific context out of `AGENTS.md`. This improves token discipline and lets tools with prompt caching benefit from a stable prefix.

Required `AGENTS.md` language:

```markdown
## Context Loading

Use progressive disclosure: load context just in time, from broad route to narrow source. Before changing code:

1. Read `docs/README.md`.
2. Follow the task router or relevant index.
3. Open only the specific decision, reference, data contract, repo contract, or generated artifact needed for the task.
4. Prefer pointers, summaries, generated indexes, and targeted search results before loading long raw files.

Do not load broad documentation sets, full ADR archives, generated schemas, or large source files unless the task requires them.

## Missing Context

Missing context is a harness signal.

If required context is missing, stale, contradictory, or repeatedly rediscovered:

1. Do not guess silently.
2. Add or update the smallest appropriate harness document.
3. If the correct update is unclear, leave a small TODO with the missing context and source needed.
4. Mention the harness gap in the PR summary.

Repeated clarification from a human should usually become durable harness context.

## Handoff and Migration Scope

Treat handoff docs, issue bodies, and PRD-style prose as hypotheses, not specs. Before designing changes that rely on a claim like "page X shows Y depending on Z", verify it by running the app, inspecting rendered output, or reading the rendering code.

Before adding, removing, or moving user-visible controls across multiple pages or components, write a compact scope table in the plan, PR body, or issue comment: page/component, what it currently displays, which new or changed parameters affect those displayed values, and the one-sentence user-visible difference after the change. If a row has no affected displayed values or only an infrastructure-only difference, remove it from scope or ask the human before proceeding.

Do not infer page semantics from table names, file names, route names, or shared infrastructure. If two or more consecutive commits are fixing regressions introduced by the migration itself, pause and revalidate that the scope solves a real user-visible problem.

Scope drift is not only a handoff-reading failure: current frontier models may also invent unrequested work — extra features, extra hardening, styling or refactors outside the stated task — without any ambiguous input to misread. Treat unrequested additions the same as missed requirements: cut them from the change and note them as candidates rather than shipping them silently.

## Harness Self-Correction

Before declaring work complete, check whether the task exposed a repeated mistake, durable missed context, missed ADR, stale doc, wrong command, missing sensor, missing guide, or context route gap.

Add generic self-review or "double-check before finishing" prompting to harness instructions only when the current model has demonstrated a measured miss on this repo's tasks. Frontier models self-verify natively; blanket self-review scaffolding causes over-verification and wasted tokens without quality gain. This does not limit explicit deterministic evidence: running quality gates, migration checks, validators, and safety validations remains required wherever the repository or platform mandates them.

If yes, update the smallest durable harness surface in the same PR: `docs/README.md`, decision memory, a contract, a script, a review rule, a skill, or a focused doc. If the right fix is unclear, record a marker in the PR body, review thread, issue, or configured feedback log, such as `harness:miss-adr`, `harness:missing-guide`, `harness:missing-sensor`, `harness:wrong-command`, or `harness:context-rot`.

If review finds two issues in the same defect family, stop point-fixing examples. Name the missing model or decision surface, update the fixture/regression matrix, and fix the class before continuing. Do not defer in-scope defects as follow-up work merely because review churn is high.

When PR review repeatedly fails to converge, first check whether a smaller control already resolves it: limit review to blocking findings, or escalate the first unresolved disagreement to the human owner. Add a ceiling only if those do not. By default, count up to five distinct reviewed heads per PR, starting with the first reviewed head. After a class fix, continue only for a finding that demonstrates a violation of an accepted requirement, active decision, or applicable invariant, including required validation and preserved behavior. If the same defect family recurs after the class fix, stop patching and revisit the underlying decision or escalate to the owner. Refute findings verified wrong with evidence. At the ceiling, stop changing code. Post open blockers and their evidence in the review thread (or the issue or a direct handoff when no PR exists) and escalate to the human owner. If no blockers remain, conclude the review subject to required validation. Only a human may raise the total ceiling; the agent running the loop never raises its own. Continue the existing numbering if review resumes. Revisit the ceiling if material defects escape or escalation repeatedly interrupts resolvable reviews.

Do not solve repeated mistakes only in provider memory, scratchpads, plans, or PR comments.

## Provider Memory

Provider memory is advisory. Repository files are authoritative for project facts, architecture, commands, contracts, and decisions.

If Codex, Claude, Gemini, Copilot, IDE memory, or another agent memory conflicts with active repo docs, active decisions, active contracts, code, tests, or the current user request, follow the repo/current-request source and mention the conflict.

Do not store durable project facts only in provider memory. Promote durable facts into repo docs, decisions, contracts, scripts, or review rules.

## Harness Rules

- Search decision memory before changing an established pattern.
- Prove the cause before removing, bypassing, or adding a fallback around a worker, queue, cache, transaction, boundary, or check. If the cause or the governing decision is missing, stop and bring the evidence to the owner.
- Get the owner's approval before weakening a decision or its enforcement.
- Active decisions are current truth; deprecated/superseded decisions are history only.
- For large or handoff-heavy work, use a checked-in execution plan only when durable coordination justifies it; give it an explicit retirement rule and retain it after closeout only for lasting value. Use scratchpads for temporary local reasoning.
- If code changes user-visible behavior, commands, architecture, external semantics, review expectations, or reusable non-obvious patterns, update the relevant docs in the same PR.
- Apply the Harness Self-Correction rule above before calling the task done.
- Run the repo's exact unified quality-gate command before declaring work complete, for example `node scripts/check.mjs`.
- Do not add project facts to this file; put them in `docs/`.
```

### `CLAUDE.md`

If Claude Code is used, create a minimal wrapper:

```markdown
@AGENTS.md

## Claude Code

- Use repo instructions from `AGENTS.md` as the source of truth.
- Put Claude-only workflow notes here only when they cannot be expressed in `AGENTS.md`.
```

Do not duplicate the contents of `AGENTS.md`.

### `GEMINI.md`

If Gemini CLI is used, either configure Gemini to load `AGENTS.md` as a context file or create a minimal wrapper:

```markdown
# Gemini Context

Read and follow `AGENTS.md`; it is the canonical repository instruction file.

Do not duplicate repository rules here. Add Gemini-only notes only when necessary.
```

### Nested and Path/Glob-Scoped Instructions

Use nested instruction files or path/glob-specific rule systems only when a subtree has real local policy.

Good uses:

- Monorepo packages with different build/test commands
- Frontend and backend stacks with different conventions
- Generated-code directories with strict edit rules
- Security-sensitive or migration-heavy subtrees

Rules:

- Do not repeat global instructions in nested files.
- Keep nested files focused on that subtree.
- Point to relevant active decisions instead of restating long rationale.
- Add nested files to the context routing table.
- Validate that nested files do not duplicate large blocks from root instructions.

### `.github/copilot-instructions.md`

Commit this file when GitHub Copilot Chat, Copilot coding agent, or Copilot code review needs repository-wide Copilot custom instructions. Keep it as a thin adapter; do not mirror `AGENTS.md` even on Copilot surfaces that also read root `AGENTS.md`.

When present, this file is a Copilot adapter for the canonical review harness. Keep the canonical review rules in `docs/review-harness.md` or `docs/human-guide.md`, then have Copilot-specific instructions point back to that source.

Required sections:

1. **What this repo is**
   - One short paragraph describing blast radius and review bar.
2. **Before reviewing, read**
   - `AGENTS.md`
   - `docs/README.md`
   - Decision memory: `docs/decisions.md` or `docs/adr/INDEX.md`
   - Relevant data or repo contracts when the diff touches them
3. **Reject outright**
   - Hard rules.
   - Every rule must cite an active decision ID.
   - Each rule should state consequence and suggested fix.
   - A fix that removes, bypasses or adds a fallback around a worker, queue, cache, transaction, boundary or check without the proven cause, even when every check is green.
   - A loosened decision, guard, check or debt list whose quoted owner approval you cannot find at its source.
4. **Flag and request justification**
   - Softer rules where exceptions may be valid.
   - Cite decisions or contracts where applicable.
5. **Require before approving**
   - CI and quality gates
   - ADR updates for architectural changes
   - Contract updates for external data or cross-repo dependency changes
   - Docs updates for user-visible behavior, commands, architecture, external semantics, review expectations, or reusable non-obvious patterns
6. **How to phrase comments**
   - Lead with the decision or contract ID when applicable.
   - Quote the relevant line.
   - Link to the decision or contract.
   - Frame soft flags as questions.
7. **Things not to comment on**
   - Findings already handled by formatter, linter, type checker, import linter, or intentionally suppressed rules.
8. **Context rot rule**
   - Never enforce deprecated or superseded decisions or contracts.
   - If review rules conflict with decision/contract memory, comment that the harness is stale rather than enforcing the stale rule.

## Phase 5: Memory Model and Self-Growth

Encode this model into `docs/human-guide.md` and summarize it in `AGENTS.md`.

### Control Types

Use this vocabulary consistently:

| Term | Meaning | Examples |
|---|---|---|
| Guide | Feedforward control that steers the agent before it acts | `AGENTS.md`, task router, skills, architecture docs, examples |
| Sensor | Feedback control that observes after the agent acts | tests, linters, type checks, review agents, browser checks, metrics |
| Computational | Deterministic, fast, CPU/tool-based control | ESLint, TypeScript, dependency graph checks, schema validators |
| Inferential | Model-mediated semantic control | code-review agents, design review skills, LLM judges, prompt-based QA |
| Hybrid | Uses both deterministic tooling and semantic review | `/ship-pr`, full release readiness checks, human review with CI evidence |

Avoid arguing about labels when the action is clear. The purpose is to make coverage and cost visible: a repo should know which controls steer, which controls detect, which are cheap enough to run constantly, and which should be reserved for higher-risk moments.

### Control Priority Layers

Use priority layers to resolve conflicts between controls without inventing a new debate each time.

Default order:

1. Platform, legal, safety, and tool-enforced restrictions
2. Current human request and explicit approval boundaries
3. Repository source of truth: code, tests, CI, active decisions, active contracts, and agent-runtime safety docs
4. Task acceptance criteria and correctness evidence
5. Efficiency, token cost, style, and convenience

If a lower-priority control conflicts with a higher-priority one, follow the higher-priority control and record the stale or conflicting lower-priority control as a harness issue. If two same-priority active controls conflict, stop and ask the human which one to supersede.

### Harness Replaceability

Treat nontrivial harness scaffolding as something to justify and periodically prune, not as permanent product surface.

For bespoke tool wrappers, planner/executor loops, multi-agent graphs, custom memory layers, route optimizers, eval judges, or runtime middleware, record:

- The model or tool limitation this scaffold compensates for
- Why a first-party harness feature, simple repo artifact, skill, script, or deterministic CLI is not enough
- Whether the logic belongs in a guide/skill, deterministic tool, product code, or runtime safety boundary
- The removal cost if the scaffold becomes obsolete
- The review trigger: new model, new first-party harness capability, recurring false positives, runtime overhead, token bloat, or repeated agent confusion

Prefer plain files, git history, structured task contracts, skills, and small deterministic tools before adding opaque framework layers. When a model or agent tool improves, run a short upgrade review: strip away scaffolding that is no longer load-bearing, then use the regression eval or harness metrics to confirm the removal did not hurt outcomes.

Model-upgrade reviews must also audit prompt-side scaffolding, not only tool wrappers: verification and recheck instructions, forced narration or preflight steps, verbosity directives, and effort/reasoning-level settings. Vendor guidance differs by family: Anthropic's Claude Opus 5 guidance recommends removing explicit double-check scaffolding that causes over-verification; OpenAI's GPT-5.6 guidance recommends keeping a stated validation loop — give the model tools that can validate output and state what validation matters — and treating compute-per-task (reasoning effort) as a routing decision alongside context routing. Match the vendor's actual recommendation for the model being adopted. Remove or tighten generic self-review prompting that the current model executes without a demonstrated miss; add such prompting back only after the current model demonstrates a measured miss on this repo's tasks. This audit never authorizes removing deterministic evidence: quality gates, migration checks, validators, safety validations, and any repository- or platform-mandated verification remain required across model upgrades.

### Multi-Agent and Handoff Patterns

Keep multi-agent structure explicit and small.

Use:

- Skills when the repo needs a reusable procedure or judgment pattern.
- Routers when the problem is choosing the right context or procedure.
- Subagents when the work is truly parallel, requires context isolation, or benefits from independent review.
- Handoffs or task contracts when work spans sessions, branches, PRs, or ownership boundaries.
- Evaluator agents when subjective or end-to-end behavior needs a second pass that deterministic tests cannot provide.
- Adversarial validators when high-impact findings, security claims, architecture decisions, or evidence syntheses need an independent attempt at disproof before acceptance.

Before adding a multi-agent graph, document ownership, I/O contracts, shared state, arbitration when agents disagree, termination criteria, budget, and the verification signal that proves the topology helps. Be especially cautious with distributed deliberation loops: they can multiply cost and uncertainty unless an eval shows they improve outcomes for this repo.

Watch for model-initiated over-delegation as well as human-designed sprawl: current frontier models may spawn subagents for small single-context tasks where one direct pass is cheaper and more reliable. When this appears, add explicit delegation criteria (minimum task size, context-isolation requirement, or parallelism benefit) and, where the runtime allows, deterministic caps on subagent depth and count rather than prose-only reminders. Treat any such cap as an ordinary optional control: record a validation signal (for example, subagent count and task cost on comparable tasks before versus after) and a retirement or reassessment trigger tied to model or runtime upgrades, so a cap that no longer reflects current model behavior is removed instead of ossifying.

Adversarial validation should have a narrow brief:

- Original claim or patch to challenge
- Evidence the validator may inspect
- Disproof criteria and severity threshold
- Whether the validator can propose fixes or only reject/ask questions
- How disagreements are resolved and recorded

Do not use adversarial validation for routine low-risk edits. Use it when false positives, false confidence, or missed exploitability would cost more than the extra review.

Adversarial validation is not a substitute for semantic-scope verification. Before invoking adversarial review on a migration or broad refactor, the owning agent should independently verify that the change solves the right user-visible problem and include the evidence. If the review brief should challenge scope, say so explicitly; otherwise reviewers will naturally focus on local defects such as SQL, cache keys, edge cases, and race conditions.

### Resolver MECE

MECE means mutually exclusive, collectively exhaustive.

Use it for skill, task, and decision routers:

- Mutually exclusive: routes should not accidentally claim the same trigger or path with conflicting instructions.
- Collectively exhaustive: common, important user intents should have a route.
- Intentional overlap is fine when chaining is explicit. Example: final PR shipping may chain review triage, CI checks, and merge-readiness validation.

Resolver checks can start as warnings:

- Duplicate or near-duplicate trigger phrases across skills.
- Skills or docs that are never routed from any index.
- Common harness markers with no corresponding durable route.
- A task route that points to stale, deprecated, or superseded guidance.

Promote MECE warnings to failures only after at least one audit cycle, roughly 30 days for active repos, with no false positives or accepted noise, and document the promotion in a decision.

### Memory Types

1. **Working memory**
   - Current chat/session only.
   - Do not persist unless it becomes a real decision, contract, fix, or repeated lesson.

2. **Episodic memory**
   - What happened: commits, PRs, issues, review threads, incident notes.
   - Source of truth is git/GitHub, not a permanent scratchpad.
   - Branch-scoped scratchpads are allowed only if gitignored or clearly temporary.
   - Scratchpads must include branch name, owner, creation date, and deletion condition.

   Use two planning tiers:

   - **Checked-in execution plans for durable coordination** needs such as multi-agent, cross-PR, or handoff-heavy work. Store under `docs/plans/active/` while active, then move to `docs/plans/completed/` only when the plan has lasting value.
   - **Gitignored scratchpads** for single-agent execution state, including multi-hour work, local exploration, failed avenues, temporary notes, and session-only reasoning. Store under a verified-ignored path such as `.scratch/` or the repo's established local-notes directory.

   Before closing a task, promote any durable lesson from scratchpads or execution plans into semantic docs, decision memory, data contracts, repo contracts, scripts, or review rules. Then delete or archive the temporary material according to its lifecycle rule.

3. **Semantic memory**
   - Current facts about the system and domain.
   - Lives in `docs/README.md`, `docs/architecture.md`, `docs/testing.md`, `docs/ci-cd.md`, references, data contracts, and repo contracts.

4. **Procedural memory**
   - How agents should behave.
   - Lives in `AGENTS.md`, canonical review harness docs, tool-specific adapters, scripts, skills, hooks, and CI.

5. **Decision memory**
   - Why the system works this way.
   - Lives in `docs/decisions.md` or `docs/adr/`.

### Provider Memory Interop

Provider-native memory includes Codex memory, Claude Code memory, Gemini memory, Copilot/IDE memory, and any tool-specific "dreaming" or summarization feature. Treat these memories as useful recall, not as repository authority.

Use this boundary:

1. Platform, safety, and tool instructions still apply.
2. The current human request controls the current task.
3. Current repository state controls project behavior: code, tests, CI, generated schemas, and reproducible artifacts.
4. Active repository harness files control project guidance: `AGENTS.md`, `docs/README.md`, active decisions, active data contracts, active repo contracts, and current reference docs.
5. Agent-specific wrappers adapt the shared rules to a tool.
6. Provider-native memory is last. Use it for user preferences, workflow hints, and pointers to canonical repo files.

If provider memory conflicts with the repository harness, follow the repository source and mention the conflict. If provider memory contains a durable project lesson that is not in the repo, promote the lesson into the smallest appropriate harness file instead of relying on private memory.

During harness audits, ask the active agent to report which instruction and memory sources it loaded if the tool supports that. Do not fail validation just because a provider does not expose private memory internals.

### Self-Growth Rule

When a repeated or high-risk failure appears, classify the fix:

- Missing fact: update semantic docs.
- Missing data semantics: add or update a data contract.
- Missing cross-repo assumption: add or update a repo contract.
- Missing rationale: add or update a decision, with its guard.
- Missed existing decision: update the decision index, decision router, task router, or path-scoped instructions.
- Repeated workflow error: update procedural memory or a skill.
- Missing runtime boundary: add or update agent-runtime safety docs, scoped tool configuration, approval tiers, or audit checks.
- Mechanically checkable mistake: add a script/CI check.
- Review should have caught it: add or update the canonical review harness or the relevant tool-specific adapter.
- Wrong migration scope or unverified handoff claim: add a semantic-scope guide, PR prompt, review rule, data contract, repo contract, or route.
- Repeated same-family implementation defect: identify the missing model or decision surface and add or update a fixture/regression matrix before more point fixes.
- Failure happened before code was written: add or improve a guide.
- Failure escaped after code was written: add or improve a sensor.
- Existing control fired but was ignored or too noisy: improve the control's output, lifecycle, or severity before adding another rule.

Do not add every one-off mistake to always-on instructions. Promote only repeated, costly, or high-risk lessons.

Failure-to-memory classifier:

- `doc`: missing or stale current fact; update the smallest routed doc.
- `decision`: missing rationale or changed tradeoff; add or update decision memory.
- `contract`: external data or cross-repo assumption; add or update a data or repo contract.
- `skill/procedure`: repeated workflow error; update procedural memory or package a triggered skill.
- `validator`: mechanically checkable mistake; add or update a script, CI check, or warning-mode doctor rule.
- `review-rule`: semantic miss that review should catch; update the review harness or adapter.
- `reject-as-bloat`: one-off low-risk issue or already-covered issue; leave a PR/issue note instead of adding durable memory.

For every promoted item, record trigger evidence, smaller-control check, validation signal, owner, and retirement or demotion rule. If the classifier is uncertain, keep the note as a marker such as `harness:context-rot`, `harness:wrong-command`, `harness:handoff-claim`, or `harness:prediction-miss` until a second occurrence or fresh-context review proves it is worth promotion.

Self-improving memory loops are experimental unless the repo has a controlled eval setup. If the repo tries failure-to-memory learning, keep it outside always-on instructions at first:

- Store candidate rules, examples, or mixed artifacts in an eval or lab area.
- Require a fixed task set, before/after metrics, and a rollback path.
- Promote only artifacts that improve success, cost, human-touch rate, or safety without increasing drift.
- Keep capacity limits so learned memory cannot grow without bound.
- Record whether the artifact belongs in a doc, decision, contract, skill, validator, or should be discarded.

Do not broadcast self-generated rules across agents or branches without evidence from the repo's own tasks.

### Harnessify Path

Add a `harnessify`, `workflow-to-control`, or similarly named skill/guide when the repo has enough agent iteration that repeated friction needs a standard triage path.

Location rule: a short harnessify note may live in `docs/human-guide.md`, but if it grows beyond a compact checklist or includes marker thresholds, candidate-fix priority lists, or a skill-creation gate, put it in `docs/harnessify.md` and link to it from `docs/human-guide.md`.

This is not a generic skill generator. It answers: what is the smallest durable harness control that prevents this specific repeated failure?

Checklist:

1. Evidence: PR, review comment, marker, incident, or repeated human correction.
2. Failure mode: missing fact, missing route, missing decision, missing contract, missing sensor, noisy sensor, or stale guidance.
3. Smallest durable fix: semantic doc, ADR, data contract, repo contract, skill, validator, PR template, review rule, or health-report action.
4. Routing: how future agents discover it.
5. Enforcement: whether a deterministic check should exist now, later, or never.
6. Validation: test, fixture, eval, or manual audit question that proves the fix works.
7. Retirement: what signal says the control can be removed, weakened, or moved out of always-on context.

Prefer harnessifying repeated workflows and misses over adding more root instructions.

Skill-creation gate: before creating a new skill, at least two smaller controls should have been tried and shown insufficient, unless the workflow is clearly repeated, multi-step, and procedural. Smaller controls include semantic docs, ADRs, contracts, validators, PR template prompts, review rules, or examples. "Considered but not tried" is not enough evidence for a new skill unless the risk or cost of trying the smaller control is explicit.

Good skill candidates are procedural workflows already backed by triggered docs, such as contract-memory work across `docs/data-contracts/` and `docs/repo-contracts/`. Keep the skill as a route into the workflow and examples, not a duplicate copy of the full optional module.

When a skill passes that gate, align it with the [public Agent Skills specification](https://agentskills.io/specification) instead of creating a provider-only prompt file:

```text
.agents/skills/<skill-name>/
  SKILL.md
  scripts/      # optional
  references/   # optional
  assets/       # optional
```

Minimum `SKILL.md` frontmatter:

```markdown
---
name: <skill-name>
description: Explain exactly when this skill should and should not trigger.
---
```

Skill admission rules:

- Trigger evidence: the workflow is repeated, procedural, multi-step, or expensive enough that a routed doc or validator is not enough.
- Smaller control: record why a doc, ADR, contract, checklist, PR template prompt, or deterministic script alone would miss the workflow.
- Validation: `name` matches the parent directory, `description` names the trigger and boundary, optional frontmatter fields stay within the Agent Skills specification, scripts have exact test commands, and references are loaded only on demand.
- Retirement: delete, merge into docs, or demote the skill when a first-party tool replaces it, usage disappears, trigger overlap causes routing noise, or the workflow becomes simple enough for a smaller control.

Do not create a skill merely to make optional template material portable. Skills are pulled context for real workflows, not a second always-on manual.

### Conflict Resolution

When facts conflict:

1. Current code plus passing tests wins for implementation behavior.
2. Active decisions and active contracts win over deprecated or superseded ones.
3. More specific path-scoped instructions win for files in that path.
4. Provider-native memory loses to current repo sources and the current human request.
5. If docs and code disagree, fix the docs or flag the conflict before coding further.
6. If two active decisions or contracts conflict, stop and ask the human which one to supersede.

## Phase 6: Deterministic Gates

Add deterministic checks so correctness does not depend on agents remembering prose.

### Unified Quality Gate

Create or update one exact quality-gate command that runs all required checks. Use `scripts/check.*` only as template notation while authoring this bootstrap; implemented repos must document a runnable command such as `node scripts/check.mjs`, `python scripts/check.py`, `bash scripts/check.sh`, or `make check`.

It should include, as applicable:

- Format check
- Linter
- Type checker
- Unit tests
- Integration tests that are safe locally
- Architecture or import boundary checks
- Doc validation
- Harness validation
- Contract validation when data/repo contracts exist

Make the gate fail when a test command selects zero tests. Keep the runner's own failure on and remove flags such as `--passWithNoTests`; where the runner exits `0` on an empty selection, as newer `node --test` does for a pattern that matches no file, make the gate check that matching test files exist. Select test files by pattern or folder, not a hand-kept list that a new file can miss.

Support `--fix` when the repo has reliable auto-fixers.

### Architecture Enforcement

For structural changes, use the [complexity budget](references/simple-architecture.md#complexity-budget) in the existing task summary. Name the owner and the structural additions and removals. For additions, explain which requirement the simpler design would fail. In [review](references/simple-architecture.md#review), check the budget against the diff and identify what can be removed while preserving supported behavior.

Choose the sensor for a [guard](#guard-what-holds-a-decision) by the kind of rule:

| Kind of rule | Sensor that works | Where it blocks | Bad case to prove it on | What it cannot see |
|---|---|---|---|---|
| Boundary: who may import, call or write what | Source check over all files, with an exception list that only shrinks | Merge | A forbidden call in a new file | Calls assembled at run time |
| Placement: worker, queue, cache | Source check against fallbacks to the slow path, plus a test that runs each client with every platform's settings | Merge | A fallback for one platform | Real speed on a device |
| Speed and size | Measured limit on the real engine and device; at merge, a count that stands in for it | Release; the count at merge | A deliberately slower version | Other devices and data sizes |
| Never written or rewritten | Database constraint or trigger; otherwise a fixed list of writers; for shipped files, a check on the change's diff | The write, with a test of the refusal at merge | The forbidden write or edit | Rows from before the constraint |
| Data survives: migration, backup, deletion | Run on a filled database and compare every column, for every table in the schema | Merge | A dropped value; a new table nobody handled | Data shapes the sample lacks |
| Runtime state: what memory, screen and store hold after a failure | Test on the real path with an injected fault; assert that nothing changed | Merge | State updated before the write is confirmed | Faults nobody injects |
| Generated files; files that change together | Regenerate and compare; for pairs, compare the change with its base | Merge | A hand-edited output; a rule changed without its companion | Whether the companion edit is right |
| Access and ownership | Call every route in the route table with own and foreign records; check the answer and the side effects | Merge | A route that trusts an ID from the caller | Entry points outside that table |
| Look and layout | One measuring function on every shipped screen, in each state and text size | Merge | A screen that breaks the limit | Whether it looks right |
| Build, host, release | The start or deploy step refuses; a merge check keeps that refusal in place | Start or deploy, and merge | A wrong value; a commit with red checks | Later changes by hand on the host |
| Agent actions: commands, permissions, owner's yes | Tool deny rule, token scope or host setting | Before the action | The forbidden command | Other tools with the same power |
| Judgement: simplest design, tone, sequence | `review only`, with a named question | Review | None | Everything the reviewer misses |

Three holes that leave every check green:

- **It runs but does not stop.** A status that the host does not require, a skipped job, a scheduled alarm or a local script is not a guard.
- **There is a second way in.** Look for another merge script, the host's API, an old repository name, a flag or variable that skips rules, and a lenient mode of the same command. Close it or guard it too.
- **A list kept by hand.** Derive tables, routes, files and screens from the schema or the code, or fail on an item the list does not know.

### Baseline ADRs

Add these if applicable:

- **Pinning policy.** Defines minimum pinning expectations for GitHub Actions, package installs in CI, pre-commit hooks, external installer scripts, containers, and generated lockfiles.
- **Parser vs regex policy.** If the harness validates structured files like YAML, JSON, TOML, Markdown, XML, SQL, or schemas, define when regex is acceptable and when the check must graduate to a parser.
- **Agent scratchpad policy.** Defines where temporary plans and notes may live, how they are scoped, and when they are deleted.
- **Docs/contracts as source of truth policy.** Defines which facts belong in docs, data contracts, repo contracts, scripts, and issue/PR history.

### `scripts/validate-harness.*`

Add a harness validator that checks:

- `AGENTS.md` exists and stays under the configured line/byte budget
- `CLAUDE.md` and `GEMINI.md`, if present, are wrappers and do not duplicate large sections
- `docs/README.md` exists and links to required docs
- Required durable docs include freshness metadata when the repo enables metadata checks
- Decision index exists and includes compact routing metadata when the repo has many or split decisions
- Every active decision has status, area, applies-to, read-when, rule, and detail/anchor metadata when decision routing is enabled
- Every ADR file is listed in the decision index, and every index detail link resolves
- Decision router, if present, returns active decisions and does not route to deprecated/superseded decisions
- Deprecated/superseded decisions are not referenced by active hard review rules
- Every decision cited in the canonical review harness exists and is active
- Tool-specific review adapters, if present, point back to the canonical review harness
- Every hard review rule cites a decision ID
- Broken internal doc links fail the check
- Optional docs with `last_verified` fields are not past the configured stale threshold
- Decision IDs are unique, the index matches its records, and every active decision has a valid guard or is on the shrinking debt list (the doctor's `--decision-gate`)
- Duplicate command definitions or duplicated instruction blocks are reported as rot risks
- Data contracts referenced by `docs/data-contracts/INDEX.md` exist and have metadata
- Repo contracts referenced by `docs/repo-contracts/INDEX.md` exist and have metadata
- `AGENTS.md` includes the provider-memory precedence rule
- If `docs/agent-runtime.md` or `docs/agent-runtime-safety.md` exists, `AGENTS.md` includes the agent-runtime safety rule and the runtime doc links to its verification checks
- If behavioral anchors, evidence packs, code-search adapters, or fault-injection profiles exist, their indexes or docs are reachable from the task router or relevant runtime/eval docs

Run this validator in the repo's exact unified quality-gate command and CI or equivalent automation. Bootstrap plans should treat that wiring as part of the default required core, not as an optional follow-up or manual reminder.

### Freshness Metadata And Memory Doctor

Use durable metadata only for load-bearing harness memory, not every Markdown file. Start with warning-mode audits before enforcing freshness or supersession as a PR failure.

Recommended frontmatter fields for active decisions, split ADR files, data contracts, repo contracts, source-heavy evidence packs, and other durable artifacts once they become load-bearing:

```yaml
---
# Allowed status values: active, draft, deprecated, superseded
status: active
owner: <team or role>
source_of_truth: <canonical source or owner-reviewed route>
last_reviewed: YYYY-MM-DD
review_after: YYYY-MM-DD
provenance: <manual audit, generated check, owner review, fixture, or source citation>
supersedes: <artifact id/path or none>
superseded_by: <artifact id/path or none>
---
```

Freshness metadata admission rules:

- Trigger evidence: the artifact guides future work, encodes an external assumption, or is cited by a validator, review rule, index, or task router.
- Smaller control: a short route update or local test is not enough because stale or superseded memory would still mislead future agents.
- Validation: a warning-mode doctor or harness validator can identify missing metadata, stale review dates, broken routes, and supersession gaps.
- Retirement: remove or demote metadata when the artifact is no longer load-bearing, a generated source covers it, or warnings prove noisy.

Add a warning-mode command such as `node scripts/harness-doctor.mjs` before adding hard failures, and wire it into the repo's CI or unified quality gate during bootstrap so humans do not have to remember to run it. If the repo has no CI, name the equivalent automated runner before accepting the bootstrap. The first doctor should prioritize actionable findings:

- Missing lifecycle metadata only in directories the template treats as load-bearing, such as split ADRs and `docs/data-contracts/` or `docs/repo-contracts/`.
- Stale `review_after` dates when metadata already exists.
- Broken internal Markdown links and index routes.
- The warning-mode doctor can flag oversized single-file decision logs, missing recognizable index links, and duplicate IDs in supported decision layouts.
- Optional-module detail leaking into always-on instruction files.
- Obvious duplicate guidance across always-on adapters.

In this audit mode the doctor exits `0` when warnings are present; `--decision-gate` is separate and blocks from the first day. Promote any warning to a failing check only after at least one audit cycle shows low noise and an active decision records the promotion.

### Optional Contract Coverage Checks

Add only when signal is reliable:

- If SQL references a table, it should appear in `docs/data-contracts/INDEX.md`.
- If code references another repo, generated artifact, external service, or shared package, it should appear in `docs/repo-contracts/INDEX.md`.
- If a generated artifact is required, it should be reproducible by a documented command.
- If agent-specific instruction files exist, they should point back to `AGENTS.md`.

Prefer warnings at first. Promote to failures once the signal is reliable and low-noise.

## Phase 7: PR Hooks and Human Workflow

Add or update `.github/pull_request_template.md` when the repo uses GitHub PRs.

Recommended section:

```markdown
## Harness Impact

- [ ] Updated relevant docs / ADR / reference
- [ ] Updated data contracts
- [ ] Updated repo contracts
- [ ] Added or updated enforcement/checks
- [ ] Loosens a decision, its guard, its check or the guard debt list; the owner's words: <link>
- [ ] No harness impact

## External Context

- [ ] This PR uses external data
- [ ] This PR depends on another repo/system
- [ ] This PR changes behavior other agents are likely to reuse
- [ ] None

## Semantic Scope

- [ ] User-visible payoff is stated for every migrated page/component/command
- [ ] Scope table or verification evidence is included or linked when this is a broad migration
- [ ] Handoff, issue, or PRD claims were verified against running behavior, rendered output, or source that owns the display
- [ ] Scope excludes pages/components/commands whose displayed behavior is not affected
- [ ] Not applicable

## If no harness update was made

Explain why existing context remains accurate:
```

Change rule:

If modifying schema usage, data semantics, cross-repo behavior, public/internal interfaces, non-obvious domain logic, user-visible controls, migration scope, or agent workflow assumptions, update the relevant harness file or explicitly state why no harness update is needed.

When PR automation repeatedly asks for evidence about an unaffected surface, document the affected surface for each conditionally required section it enforces. Have the existing check evaluate applicability from the diff or authoritative proof. Allow a one-line evidence summary when all relevant predicates are false. If a predicate is unknown, run its normal evidence path.

For example, compare the complete scoped generated outputs from base and head using the same inputs and toolchain. Require the output census if any output differs or the comparison cannot prove equality. A docs-only change with verified identical outputs can use `Affected surface unchanged. <comparison and result>.` Evidence for independently affected interfaces, docs, or gates still applies. Retire the short form if the section becomes manual or redundant.

This rule is intentionally lightweight. The goal is to make drift visible, not create process overhead.

When existing automation can derive an observation from CI or PR events, use those events. During review, an independent reviewer may record an explicit marker for friction the events cannot establish. Authors may still flag their own observations; attribute those separately.

## Phase 8: Measurement Layer

Create a low-token, deterministic measurement layer. Agents should not spend normal task time self-evaluating the harness. Scripts and CI should collect most evidence.

Start with a minimal local baseline: always-on instruction size, required-file presence, broken-link count, validator pass/fail, active decision count, and contract count when contracts exist. Add GitHub/PR metrics, scheduled trend reports, and standing issues only when the repository actually has an active PR workflow, recurring agent iteration, or enough history to make the numbers meaningful.

The measurement layer has four possible parts:

1. **PR-time harness checks**
   - Use when the repository has pull requests, merge requests, or a comparable review gate.
   - Purpose: catch immediate drift introduced by the PR.
   - Required command: run the repo's exact unified quality-gate command, which must include harness validation once the harness exists.
   - If the repo separates checks, run the repo's exact harness validator command directly in the PR workflow too.
   - Output: CI status plus a short job summary.

2. **Minimal local metrics baseline**
   - Run locally and in CI once the harness exists.
   - Required output can be small JSON or a concise text summary.
   - Do not require `gh`, PR history, scheduled CI, or external service access.

3. **Scheduled harness health report**
   - Trigger only for active repos, high-iteration agent workflows, or repos where humans want recurring drift reports.
   - Default cadence: weekly for active/high-churn repos, biweekly or monthly for low-churn repos.
   - Recommended command: the repo's exact harness-audit command once the audit wrapper exists, for example `node scripts/harness-audit.mjs --window-days 30`.
   - Output: GitHub Actions job summary plus a JSON artifact. Optionally update one standing GitHub issue or append compact history to `docs/harness-metrics/history.jsonl`.

4. **Task and PR event capture**
   - Derive observations from existing CI or PR events when available. Start with one signal, such as a completed failed attempt followed by a completed successful attempt for the same head and check. Revisit it after one audit window and drop it if unused.
   - Use independent review markers for friction the events cannot establish. Attribute author reports separately and treat missing observations as unobserved.

Default CI policy:

- Fail PRs for deterministic harness violations: missing required files, broken internal links, invalid indexes, duplicate active decision IDs, active decisions without a valid guard, missing required metadata, stale active rules that exceed the repo threshold, and active review rules that cite missing or superseded decisions.
- Warn first for heuristic checks: contract coverage scans, broad dependency detection, stale optional references, duplicate prose similarity, and provider-memory conflict markers.
- Promote warnings to failures only after the check is reliable, low-noise, and documented in an active decision.

If the repository uses GitHub Actions, create or extend a workflow for the PR check. Add a scheduled report workflow only when scheduled harness reporting is enabled. If it uses another CI system, implement the same lifecycle there.

### Routed Measurement Detail

Keep Phase 8 as the adoption spec. When a repository accepts deeper measurement, route implementation detail to [`templates/references/measurement-layer.md`](references/measurement-layer.md).

That reference covers:

- `scripts/harness-metrics.*` JSON shape and optional categories
- `scripts/harness-health.*` advisory/strict behavior and exit codes
- human correction markers for PR bodies, issue comments, inline review comments, and review submissions
- feedback-log shape for frequent agent iteration
- metrics storage and scheduled report destinations
- optional harness regression evals and prediction checks

Do not copy the whole reference into consuming repos. Pull only the smallest section that matches accepted trigger evidence. Keep GitHub/PR metrics, health reports, feedback logs, and evals absent until local history proves they are worth their cost.

## Phase 9: Garbage Collection and Audit

Create a lightweight audit command or documented workflow.

Recommended command:

```bash
<exact harness validator command>
<exact harness metrics command>
<exact harness health command, if enabled>
```

If useful, add an exact `scripts/harness-audit.*` command that runs:

- Harness validator
- Health report wrapper, if present
- Metrics script
- Doc link checker
- Architecture check
- Decision citation check
- Decision index/router check
- Control inventory check
- Contract coverage checks
- Stale reference/contract checks

The audit output should answer:

- Which always-on files grew?
- Which docs, references, or contracts are stale?
- Which decisions/contracts are superseded but still enforced?
- Which decisions are active but not routable by task or file path?
- Which guides or sensors lack an owner, failure mode, lifecycle, or retirement signal?
- Which controls have not fired or helped in recent history and may be stale?
- Which bespoke scaffolds look obsolete after model or first-party harness upgrades?
- Which review rules lack decision backing?
- Which data or repo dependencies lack contracts?
- Which agent runtime tools have broad credentials, missing approval tiers, missing audit logs, or unclear kill switches?
- Which behavioral anchors are stale, noisy, or missing for repeated drift?
- Which evidence packs have durable conclusions that should be promoted or archived?
- Which harness misses recurred?
- Which health-report actions have stayed open across multiple audits?
- Which checks are slow enough to discourage agent use?

Audit cadence:

- Small repos: monthly or after major feature batches
- High-churn repos: weekly
- Harness/infrastructure repos: weekly, with CI summary

Run the audit cadence through scheduled CI where possible. Manual audits are a fallback for repos without scheduled CI.

Default to reports. Open cleanup PRs only for mechanical fixes or when the human explicitly enables auto-cleanup.

## Phase 10: Validate the Harness

Before considering the bootstrap complete, validate that the harness works as a context-routing system.

Manual validation:

- Where do I start?
- Which context file should I read?
- What should I avoid loading?
- What command checks my work?
- What should I update if I discover missing or stale context?
- Which controls are guides, and which controls are sensors?
- Which fast sensors should run before I ask for review?
- Which harness controls are intentionally absent because the repo has no trigger yet?
- What should I do if external data or cross-repo assumptions are involved?
- What should I do before changing agent tools, runtime permissions, or autonomous workflows?
- What should I do when source-heavy research needs traceable evidence?
- What should I do if long-running agents repeatedly drift from known behavior rules?
- What should I do if provider-native memory conflicts with the repo harness?

Mechanical validation:

- Required files exist.
- Index links resolve.
- Metadata is present where required.
- Decision index routes tasks or changed paths to the relevant active decisions when the repo uses split or verbose decision memory.
- Control inventory exists for mature/high-churn repos and names direction, execution type, lifecycle, failure mode, and owner.
- Nontrivial controls have a retirement or reassessment signal.
- Bespoke harness scaffolds have model/tool-upgrade reassessment triggers.
- Agent runtime safety docs exist when write tools, shared credentials, production access, or autonomous workflows are present.
- Behavioral anchor docs and sensors exist only when repeated behavioral drift triggers are present.
- Evidence packs are promoted or archived after durable decisions are made.
- URL-fetchable context maps, if present, resolve to current canonical context files.
- Health report, if present, summarizes validators and metrics into prioritized actions.
- Agent-specific instruction files point to the shared source of truth.
- Optional contract checks are warnings or failures according to confidence.
- The harness doctor or validator runs from CI or equivalent automation; the local command is documented for fast feedback only.
- PR-time harness checks are wired into CI.
- Scheduled harness metrics or audit reporting is wired into CI or the repo's equivalent automation.

Cross-agent validation:

- Shared rules live in `AGENTS.md`.
- Agent-specific files are adapters, not divergent sources of truth.
- Instructions avoid tool-specific assumptions where possible.
- Tool-specific assumptions are isolated and labeled.
- Provider-native memory is treated as advisory and never as the only source for project facts.
- Repo-local skills, when present, use `SKILL.md` standard frontmatter and stay routed optional capabilities rather than duplicate project facts.

## Phase 11: Establish the Baseline

After creating and validating the harness, establish the first known-good baseline. This is the reference point for future harness metrics, rot audits, and self-growth decisions.

Steps:

1. Run the repo's exact unified quality-gate command.
2. Run the repo's exact harness validator command.
3. Run the minimal local metrics command; run GitHub/PR metrics only when that module is enabled.
4. Run contract coverage checks if data contracts or repo contracts exist.
5. Record the current guide/sensor inventory if the repo is mature enough to need one.
6. Verify PR-time harness checks are wired into CI or document the exact follow-up.
7. Verify scheduled harness reporting is wired into CI when that optional module is enabled, or document why it is intentionally absent.
8. Fix existing violations or document why they are accepted temporarily.
9. Record the initial metrics baseline.
10. Record known harness gaps as explicit follow-up work.
11. Open a bootstrap PR that includes the harness files, baseline metrics, accepted temporary violations, automation status, and known follow-up work.

The baseline should answer:

- What is the current always-on instruction size?
- Which decisions, contracts, and references are active?
- Which guides and sensors are active, and which are computational vs inferential?
- Which rot indicators are already present?
- Which checks are blocking versus warning-only?
- Which controls lack enough evidence to justify their cost?
- Which runtime safety boundaries are active, if any?
- Which behavioral drift or evidence-pack modules are active, if any?
- Which optional modules are intentionally absent because their triggers are not present?
- Should remote-agent context maps or a health-report wrapper exist yet, or are they intentionally absent?
- What should future agents improve first?

Do not treat baseline imperfections as automatic blockers. The goal is to make the starting state explicit so future changes can be measured against it.

## Bootstrap Checklist

- [ ] Survey repository structure, tooling, docs, external data, and cross-repo dependencies
- [ ] Produce a short setup plan before writing harness files unless the human asked to skip the plan gate
- [ ] Identify existing guides and sensors before adding new controls
- [ ] Decide whether `llms.txt` / `llms-full.txt` are needed for remote agents
- [ ] Create or update `AGENTS.md`
- [ ] Keep `AGENTS.md` concise and route to `docs/README.md`
- [ ] Add the provider-memory precedence rule to `AGENTS.md` and `docs/human-guide.md`
- [ ] Normalize agent-specific instruction files to point back to `AGENTS.md`, if present
- [ ] Create or update `docs/README.md`
- [ ] Create or update `docs/architecture.md`
- [ ] Create or update decision memory: `docs/decisions.md` or `docs/adr/`, with a guard per active decision and the decision gate as a required status
- [ ] Add a compact decision index with status, area, applies-to, read-when, rule, and detail/anchor fields
- [ ] Add a decision-router script when decision count, file length, or repeated misses justify it
- [ ] Create or update `docs/testing.md`
- [ ] For parsers, classifiers, planners, resolvers, migrations, command runners, or safety gates, define false-safe/false-blocking risks and a fixture matrix before review
- [ ] Create or update `docs/ci-cd.md`
- [ ] Create or update `docs/human-guide.md`
- [ ] Add a control inventory for mature/high-churn repos, classifying guide/sensor and computational/inferential controls
- [ ] Record failure mode, lifecycle, owner, and retirement signal for nontrivial controls
- [ ] Add focused reference files only when triggered
- [ ] Add internal data-store docs only when repo-owned persistence semantics are load-bearing
- [ ] Add task contracts only for long-running, multi-agent, or handoff-heavy work
- [ ] Add `docs/harnessify.md` or a harnessify/workflow-to-control skill only when repeated harness friction justifies it
- [ ] If repo-local skills exist, validate their `SKILL.md` frontmatter, trigger descriptions, routed references, and retirement rule
- [ ] Add agent-runtime safety docs only when agents can touch real systems, secrets, user data, shared credentials, or autonomous jobs
- [ ] Add behavioral anchors only when long-running agents repeatedly drift from stable behavior rules
- [ ] Add evidence packs only when source-heavy research needs traceable claims and freshness tracking
- [ ] Add OTel-style trace guidance only when long-running or production agent runs need cross-step observability
- [ ] Add MCP or other explicit tool-contract validation only when tool servers/clients are load-bearing
- [ ] Add fault-injection profiles only for production agent runtimes or brittle tool integrations
- [ ] Add adversarial validation only for high-impact findings, security claims, or decisions where disproof is worth the extra pass
- [ ] Add a code-search adapter only when it measurably reduces token load or discovery time versus `rg` plus selective reads
- [ ] Add durable metadata to important harness docs
- [ ] Add data contracts only if external data triggers are present
- [ ] Add repo contracts only if cross-repo triggers are present
- [ ] Add trigger rules so future agents know when to add data/repo contracts later
- [ ] Add context rot and garbage-collection guidance
- [ ] Prefer programmatic state surfaces over raw context dumps for large, changing, or inspectable state
- [ ] Add or update one exact unified quality-gate command and use that exact command in docs and agent instructions
- [ ] Add basic warning-mode harness validation and wire it into the quality gate and CI or equivalent automation
- [ ] Add contract coverage checks if practical
- [ ] Add or update the canonical review harness; add `.github/copilot-instructions.md` as an adapter only when Copilot is used
- [ ] Add or update PR template harness-impact questions
- [ ] Add semantic-scope prompts for broad migrations or user-visible control changes
- [ ] Use existing CI or PR events for observations and independent review markers for friction the events cannot establish
- [ ] Add a minimal deterministic local metrics script
- [ ] Add GitHub/PR workflow metrics and scheduled trend reporting only when the repo has an active PR workflow or high agent iteration
- [ ] Add an agent-readable health report only when validators/metrics need prioritization
- [ ] Include marker counts from PR bodies, issue comments, inline review comments, and review submissions when a PR/issue workflow is available, with author and independent reviewer observations attributed separately
- [ ] Include guide/sensor or control-coverage metrics when a control inventory exists
- [ ] Include runtime-safety metrics when agent runtime safety docs or production agent tools exist
- [ ] Include behavioral-drift metrics when behavioral anchors exist
- [ ] Record a prediction for nontrivial harness edits and verify it during the next audit
- [ ] Validate resolver reachability and MECE overlap when the repo has skills or many routed docs
- [ ] Wire PR-time harness checks into CI
- [ ] Wire scheduled harness metrics or audit reporting into CI only when scheduled reporting is enabled
- [ ] Choose report destination: job summary, artifact, standing issue, or compact committed history
- [ ] Add feedback log only if agent iteration is frequent enough to justify it
- [ ] Run and document harness validation commands
- [ ] Establish and record the initial harness baseline
- [ ] Bootstrap PR includes baseline metrics, accepted temporary violations, automation status, and known follow-up work

Do not create empty optional systems just because they exist in this template. Install trigger rules so future agents know when to add them.

## Summary

This harness is designed to:

- Provide the right context at the right time
- Preserve a typed and tiered memory system
- Prevent incorrect data and cross-repo assumptions
- Scale across repositories and agents
- Grow when new dependencies or repeated confusion appear
- Classify controls as guides/sensors and computational/inferential checks
- Keep always-on context thin while letting routers, skills, docs, reports, and contracts carry richer pulled context
- Retire or weaken controls whose assumptions no longer justify their cost
- Catch drift mechanically when practical
- Verify user-visible semantic scope before broad migrations
- Reduce context rot through metadata and garbage collection
- Improve through feedback, checks, contracts, and metrics

The system should remain small, composable, discoverable, cross-agent compatible, enforced, measured, and continuously improving.
