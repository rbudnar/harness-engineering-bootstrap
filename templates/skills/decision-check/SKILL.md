---
name: decision-check
description: Check the final diff in the existing independent review when the repo has no hosted reviewer.
---

# Decision Check

Have someone other than the author check the exact final head. Repeat after a head change.

1. Run the rule lookup on old and new changed paths. Check the base for removed rules and checks. Read the matching records and any applicable always-read rule.
2. Check for broken rules and weaker enforcement, including fixtures, skips, and CI wiring. For the cause-proof rule, look for proof of the cause in the existing change evidence.
3. Report each broken rule and each looser rule or check on one line with its location. A looser rule waits for the owner. Report `none` when clear.
