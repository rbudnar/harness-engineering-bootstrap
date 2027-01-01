## Simple architecture

Make the system easy to understand, change, test and operate.
Choose the smallest design that satisfies the complete requirement.
Minimize the complexity of the resulting system.
A smaller diff is useful only when the resulting design is sound.

### Before implementation

1. State the required result in one sentence.
2. Identify the ordinary operation from input to result.
3. Identify the existing owner of each changed rule and fact.
4. Read the relevant callers, data definitions and current decisions.
5. Describe the simplest solution using those owners.
6. Check one real example that could make that solution fail.

Resolve a material conflict before implementation.
Repeat this check when resuming work from an older plan.

### Where code goes

Keep related business rules and their data in the same domain.
Give each business rule and authoritative fact one owner.
Use the owner's supported operations from other modules.

- User interfaces collect input and display results.
- Application code coordinates an operation.
- Domain code decides what the operation means and what is valid.
- Storage code reads, writes and translates stored representations.
- Integration code translates external contracts and handles transport.

These are responsibilities. Use the existing project structure.
Do not create a class, file or layer for each responsibility.

Keep a rule where a reader would look to change it.
Keep a local operation local until another real consumer needs it.
Share decisions that must remain consistent.
Allow similar code to remain separate when its rules differ.

### Separation of concerns

Ask these questions for each changed rule.

- If the business policy changes, where must I edit the code?
- If the display changes, must I also change the business policy?
- If storage or transport changes, must I rewrite the business rule?
- Can another caller use the rule without importing an unrelated feature?
- Can two callers produce different answers to the same business question?

Correct avoidable coupling and duplicate decisions in the changed scope.

### Data and identity

Look for an existing representation before adding a new one.
Distinguish an entity from its attributes, relationships and uses.
Use a reference when two operations mean the same entity.
Use another row when the difference is a value.
Use another structure when the meaning or lifecycle actually differs.

Check all supported kinds of referenced data.
Include user-created data when the requirement permits it.
Derive secondary representations from their owner.
Identify how any necessary stored copy stays consistent.

### Primary path

Make the ordinary operation readable from entry to result.
Keep exceptional behavior close to the condition that requires it.
Start with a local function or direct condition.

Preserve security, validation, accessibility, data integrity,
compatibility and required failure handling.
A rare failure can require first-class protection.

### Before adding a mechanism

Apply these questions to a layer, interface, service, dependency,
option, stored representation, cache, queue or compatibility path.

1. Which current requirement needs it?
2. What is the simplest existing alternative?
3. Which supported example fails with that alternative?
4. What evidence establishes the failure or operating constraint?
5. Who owns the new behavior and its failure handling?
6. What would it cost to add this later?

Prefer direct code until a real variation needs an abstraction.
Prefer an existing module until isolation or scale requires separation.
Prefer a fixed behavior until a supported consumer needs a choice.
Prefer a measured improvement to speculative optimization.
Give temporary mechanisms a removal condition.

### Complexity budget

Start with zero unexplained additions.

Compare the base with the proposed change.
Count new and removed items in the following groups.

- Independent sources of truth and stored representations.
- Layers, interfaces and forwarding steps on the primary path.
- Runtime dependencies, services, stores and network calls.
- Options, flags, strategies and compatibility paths.

Count each distinct mechanism once in its applicable group.
Report additions and removals separately.
A deletion in one group does not justify an addition in another.

For each addition, name its requirement and the simpler alternative
that fails. Group additions that have the same justification.

Remove additions without a present justification.
Preserve required protections and supported behavior.
A fix may remove, bypass or add a fallback around a mechanism
only when the cause of the failure is known.
Otherwise stop and bring the owner the evidence.
Do not invent extra consumers to justify an abstraction.

### Review

Trace one ordinary operation through the changed code.
Find the owner of each changed decision.
Check the complexity budget against the actual diff.
For each removal, bypass or fallback in a fix, find the proven cause
and the decision that covers the mechanism. Reject the fix without them.

Choose the most costly addition.
Describe the smaller design that would remove it.
Identify the requirement that would fail.

Check whether a new maintainer can locate and diagnose a failure
without help from the author.

Report material problems with a concrete example and a smaller fix.
Treat unresolved material choices as decisions.
Do not block a change for taste, arbitrary counts or guesses.

Record the result in the existing task or review summary.
For routine changes with no structural additions, one line is enough.
