---
name: decision-check
description: Check one final PR diff for violations of applicable decision records or always-applicable review rules, weakened tests or checks, and new decision prose that belongs in a test.
---

# Decision Check

Run in the existing PR harness review as an agent or model other than the author. Verify the final head and compare it against the PR base. Repeat if the head changes.

1. Look at the changed paths and what changed. Use the repo's decision index to select active records by area, path (old and new), and `Read When` trigger. Consider the repo's short always-applicable list (up to ten rules) on every change. Open only matching records and records the diff edits. Consult the base if the diff weakens, removes, or reroutes a record.
2. Ask whether a test or check was removed or made looser, including through fixtures, skips, or CI wiring. Ask whether the diff writes down a rule a test could hold. If neither question has work and no decision or always-applicable rule applies, return `none` immediately.
3. Check the diff against the selected rules. For the cause-proof rule, look for evidence of the cause before accepting removal, bypass, or a new fallback. If enforcement was weakened, look for equivalent proof on the same bad case or an authorized change of rule. If a test now holds a whole record, it can be retired. Leave untouched records alone.

Return only violations, one per line. Give the record ID or named rule, `file:line`, why it is violated, and the smallest repair. Use a base location for deleted lines. If evidence leaves a decision in doubt, ask the owner one specific question. Return `none` when clear. Include the result in the existing review for that head.
