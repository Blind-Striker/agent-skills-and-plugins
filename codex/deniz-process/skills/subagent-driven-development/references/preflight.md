# The Pre-flight Scan

Part of $deniz-process:subagent-driven-development. Settle the checkout at
skill start; run the scan once, before dispatching Task 1.

## The checkout

Respect an approved current checkout, including main/master, and do not ask again merely because
this skill loaded. Use $deniz-process:using-git-worktrees only when isolation is requested or a concrete
conflict requires it; otherwise retain the current workspace. A new checkout choice still needs
approval, and this setup grants no permission to discard existing work.

The default branch (main/master) is a fine place to work: do not ask about it, and do not open a branch
on your own. When the repository's rules or your human partner ask for a branch, follow that.

No plan path given? Look in `~/.superpowers/plans/<project>/`, where `<project>` is the main
repository's folder name, and pass scripts the full path.

## The scan

Before dispatching Task 1, scan the plan once for conflicts, writing down
what you checked as you check it:

- tasks that contradict each other or the plan's Global Constraints
- anything the plan explicitly mandates that the review rubric treats as a
  defect (a test that asserts nothing, verbatim duplication of a logic block)

The scan's output is a table, not a verdict. One row for every pair of tasks
that share a file or an interface: the two tasks, what one produces against
what the other consumes, and what you found. One row for every task: whether
its own text agrees with itself — the tests it specifies against the code it
specifies, the files it creates against the files it later touches. "The scan
is clean" without those rows is not a scan you ran.

Write the table to the ledger. Rule on everything you find before execution
begins — each finding against the plan text that mandates it — and record
each ruling in the ledger. If the scan is clean, proceed without comment.
Rule on each conflict it surfaces — the spec is the binding authority, the
plan is its argument — record the ruling beside its row, and dispatch
Task 1. The review loop remains the net for conflicts that only emerge from
implementation.
