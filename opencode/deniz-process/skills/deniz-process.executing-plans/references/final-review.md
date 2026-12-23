# The Final Review

Part of deniz-process.executing-plans. Read it after the last task's ledger
line, before you build the review package.

## The plan's closing sections

Finish the plan's closing sections first. The last task's brief ends at the
first plan-level heading after it (`task-brief` names it), so nothing from
there on is in any brief. Read those sections and run every check they name,
comparing each `Expected:` line; fix any failure like a failing step before
building the package. Plan-authoring notes (self-review, execution handoff)
are not steps.

## The range

When the plan ran on main itself, `git merge-base main HEAD` is HEAD and the
range is empty. Use the first commit in Task 1's ledger line as MERGE_BASE.

## Without a subagent tool

Read [code-reviewer.md](../../deniz-process.requesting-code-review/code-reviewer.md) and
perform that review yourself against the package, as a separate pass after
the last task's ledger line. Write
`Final review: self-review (no subagent tool)` to the ledger, and say so in
your final message: a self-review by the author is weaker than a fresh
reviewer, and your human partner decides whether that is enough before merge.
