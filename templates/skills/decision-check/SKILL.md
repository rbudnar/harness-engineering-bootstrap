---
name: decision-check
description: Check the final diff in the existing independent review when the repo has no hosted reviewer.
---

# Decision Check

An independent reviewer checks the exact final head. Repeat after a head change.

1. Run `<rule-lookup-command> --base <merge-base> <paths...>` on old and new paths. Read matching records and always-read rules.
2. Check for broken rules and weaker checks (fixtures, skips, CI wiring). Check the change description for cause proof.
3. Report each broken or looser rule/check on one line with location, or `none`. Looser rules wait for the owner. End human PR reviews with `Rule review: clean`, `Rule review: blocked`, or `Rule review: loosened`.
