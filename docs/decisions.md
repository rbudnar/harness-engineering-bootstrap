# Decisions

| ID | Status | Area | Applies To | Read When | Rule | Detail |
|---|---|---|---|---|---|---|
| D-1 | Active | Harness | `docs/decisions.md`, `scripts/harness-doctor.mjs` | adding, changing or retiring a decision or a check | Every active decision has a valid guard. | [D-1](#d-1-every-active-decision-has-a-guard) |
| D-2 | Active | Context | `AGENTS.md`, provider adapters | editing always-on guidance | Always-on guidance stays within its size limits. | [D-2](#d-2-always-on-guidance-stays-thin) |
| D-3 | Active | Planner | `scripts/harness-bootstrap-plan.mjs` | changing the planner or adding a write mode | The planner never writes into the target repository. | [D-3](#d-3-the-planner-is-read-only) |

## D-1: Every active decision has a guard

- Status: Active
- Date: 2026-12-31
- Decision: an active decision names what stops a violation, in the form of the template's [Guard section](../templates/Harness%20Engineering%20Bootstrap.md#guard-what-holds-a-decision).
- Why: a repository removed a background worker inside a bug fix. No decision covered it, and a later fallback broke the restored rule while every check was green.
- Rejected: a warning. Nobody has to act on it.
- Consequences: the gate fails when `main` does not require the status that a guard names. Changes to the gate itself need the owner's look: every merge here waits for the owner's own yes, and only the owner's account can merge a pull request past the missing approval.
- Guard: `scripts/harness-doctor.mjs` runs as `node scripts/harness-doctor.mjs --decision-gate "origin/$BASE" --required-on "$BASE"` in `.github/workflows/template-fitness.yml`, blocks merge as `template-fitness`; seen failing on a new record without a Guard line
- Guard: `scripts/harness-doctor.test.mjs#decision gate passes the decisions of this repository` runs as `node --test scripts/*.test.mjs` in `.github/workflows/template-fitness.yml`, blocks merge as `template-fitness`; seen failing on a gate step with `if: false`

## D-2: Always-on guidance stays thin

- Status: Active
- Date: 2026-12-31
- Decision: `AGENTS.md` has at most 80 lines, each provider adapter at most 40, and all of them together at most 160. The rule is older than this record; see [dogfooding](dogfooding.md#always-on-context).
- Why: every agent pays for these lines in every session.
- Rejected: a limit by review only. The files grew one good reason at a time.
- Consequences: detail moves behind a route.
- Guard: `scripts/template-fitness.test.mjs#rejects an AGENTS.md that is one line too long` runs as `node --test scripts/*.test.mjs` in `.github/workflows/template-fitness.yml`, blocks merge as `template-fitness`; seen failing on an `AGENTS.md` with 81 lines

## D-3: The planner is read-only

- Status: Active
- Date: 2026-12-31
- Decision: the planner prints a plan and writes nothing into the target repository. The rule is older than this record; see [dogfooding](dogfooding.md#bootstrap-planner-dogfood).
- Why: people run it on repositories they have not reviewed yet.
- Rejected: a write mode, until a separate issue approves its evidence, rollback and scope.
- Consequences: people or agents apply the accepted items themselves.
- Guard: `scripts/package-entrypoint.test.mjs#package init subcommand matches direct bootstrap mode without writing target files` runs as `node --test scripts/*.test.mjs` in `.github/workflows/template-fitness.yml`, blocks merge as `template-fitness`; seen failing on a planner that leaves a file in the target
