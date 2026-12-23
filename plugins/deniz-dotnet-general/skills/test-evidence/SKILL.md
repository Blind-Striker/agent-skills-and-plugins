---
name: test-evidence
description: "Prove by running whether tests catch wrong behavior: red-green for
  an identified fix, feature, commit or PR, or a temporary mutation for a named
  suspected gap. Use when the user, a brief or a review asks for that proof. Any
  language. Works in its own copy and writes no tests. Not for finding gaps by
  reading (test-review), writing tests, coverage (coverage-analysis) or running
  tests (run-tests)."
license: MIT
user-invocable: false
---

# Test evidence

Answer one question with a run: does this test fail when the behavior is wrong, and pass when it is
right? Leave the user's checkout as it is. Do not add, edit or keep tests; report what the run showed.

## 1. Say what you prove

- Name the change: base and head commit, or the base commit plus the uncommitted diff. For a
  suspected gap, name the behavior. With neither, say what is missing and stop.
- For each changed behavior, note the input, the expected public result, the test and its assertion.
  Take the expected result from the requirement, not from the code or the test.
- A test that mocks the changed part, or computes its expected value with the same code, proves
  nothing. Report that without a run.
- If this session already saw the test fail without this change and pass with it, cite that run.

## 2. Choose the wrong version

| Change | Wrong version |
|---|---|
| Bug fix | The real code from before the fix, with today's test. If that does not compile, put only the old defect into today's code. |
| Feature | The behavior switched off or wrong, with the API kept so that it compiles. |
| Stronger test, or a suspected gap | One small fault that a caller can see. Mutate at most five behaviors, highest risk first, unless asked for more. |
| Refactor | None is needed: the same tests pass before and after. |

Never change an assertion to get a failure.

## 3. Run it in your own copy

A request for proof covers building and running in the copy. Ask first before you run code from a
source the user does not trust.

1. Make the copy outside the checkout: a detached worktree, or a plain copy of the files.
   - A new worktree has only committed files. Bring over the uncommitted diff, the untracked files,
     and any ignored local file that the build or the tests read.
   - Do not take `.git` into a plain copy. In a linked worktree it is a file that points at the user's
     own index and HEAD, so git commands in the copy would change them.
   - Never use `git stash`: all worktrees share one stash.
2. Run the smallest test selection on the right version. The named tests must run and pass. For a .NET
   command you are not sure of, load the `deniz-dotnet-general:run-tests` skill.
3. Put in one wrong version, check that the diff shows only that, build, and run the same tests.
4. Put the right version back, build, and run them again.
5. Remove the copy.

Write each version as new content, or touch the file after you copy it. `cp -p` and PowerShell
`Copy-Item` keep the old file time, and an incremental build then tests the previous binary, even when
the source hash is right. For the same reason, do not use `--no-build`.

If the tests cannot run in a copy, report "unverified". Do not change the user's files instead.

## 4. Read the result

| Result | When |
|---|---|
| detected | With the wrong version the test failed at its assertion, or with the very crash or hang that the fix removes. With the right one it passed. |
| survived | The test ran and passed with both, and a caller can see the difference. |
| preserved | A refactor: the same tests passed before and after. |
| unverified | Everything else: compile error, no test ran, skipped test, crash in setup, or a timeout or failure with another cause. |

A fault that no caller can see is not a gap; leave it out.

## 5. Report

One row for each behavior: the test, the wrong version, the result with each version, the verdict. Then
the commits or the diff, the commands, and how many tests ran. Keep "detected" apart from what you only
expect from reading. For a survivor, give the input that would catch it. The report is your answer: no
file, no pull request comment.
