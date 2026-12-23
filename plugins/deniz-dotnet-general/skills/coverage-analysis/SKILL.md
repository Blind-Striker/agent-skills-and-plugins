---
name: coverage-analysis
description: "Explain .NET coverage evidence: gaps, plateaus, target arithmetic,
  and CRAP or refactoring-risk hotspots for a project, class, file or method.
  Use only when the user supplies .NET coverage data, asks to collect coverage
  for analysis, or asks for CRAP. Not for running tests or a plain coverage run
  (run-tests), judging tests or missed bugs (test-review), or writing tests."
license: MIT
user-invocable: false
---

# Coverage Analysis

Explain what .NET coverage evidence proves and what blocks a target. Answer the
question that was asked, then stop: no tests written, no report files, no CRAP
unless the user asked for them.

| Request | Do |
|---|---|
| Explain an excerpt, a condition or a summary | Answer from the supplied text. No tools. |
| Interpret a report, a gap or a plateau | Read that report and reconcile its totals. Do not run tests. |
| CRAP, risk hotspots, "safe to refactor?" | Read the report, then [CRAP](#crap). |
| Analyze coverage, and no report exists | [Find or collect a report](#find-or-collect-a-report), then interpret it. |

"Analyze coverage", "what blocks coverage" and "why is coverage stuck" are not
requests for CRAP.

## Find or collect a report

Skip this section when the user supplied the data. If a supplied path cannot be
read, say so; do not use another report in its place.

1. **Look for an existing report.** Search `*.cobertura.xml` in the `TestResults`
   folders at the repository root, beside the test projects, and under their
   `bin` output, where `dotnet run` puts it.
2. **Use the reports of one run only.** Each run adds a new file, so a folder can
   hold reports of older code, and merging those shows removed gaps as covered.
   Take the newest run: one report per test project and target framework. If the
   code changed after that run, say that the numbers are old, or collect again
   when the user wants current numbers.
3. **Otherwise collect once.** Load the `deniz-dotnet-general:run-tests` skill for the
   command, and ask for Cobertura output in a new, empty results folder. Never
   delete or overwrite an earlier report. Run only the project or solution that
   the user or the repository names; if several fit, ask which one.
4. **Failed tests** can still leave a usable report: use it and state the
   failures. No report, or a report without the target, is a failed collection,
   not 0% coverage.

Do not add coverage packages, edit project files or install tools without
permission. If the provider is missing, name the package and the command, then
stop. For a classic non-SDK or `packages.config` project, use only the
repository's own coverage command, or ask for the Cobertura XML.

## Interpret

- A line hit proves execution, not both outcomes of a decision.
  `condition-coverage="50% (1/2)"` proves that one outcome ran, not which one.
  Recommend a test for the other outcome. Without the source, do not guess the
  predicate or say whether the true or the false case is missing.
- Take totals from the root's `lines-covered` and `lines-valid`. With several
  reports, never add the roots, because they count the same code again: use
  `data.summary` of the first script [below](#crap). If a report counts the test
  project itself, leave that out and say so. A target `T`
  needs `ceiling(lines-valid × T)` covered lines. The projected total is
  `(covered + newly covered distinct lines) / valid`. State the assumption, such
  as "this method fully covered".
- When asked whether one member can reach the target, give its maximum projected
  total. If that is too low, name one combination that is enough, with its
  covered / valid total, or say that none is.
- Method line ranges can overlap or miss class-level lines, so do not add up
  method counts as the project total. Call a member the only gap just when its
  uncovered lines equal the project's.
- Name every member below the threshold (default: 80% lines, 70% branches). Give
  detail for the blockers and one sentence for the rest.

## CRAP

`CRAP = complexity² × (1 − line coverage)³ + complexity`. More than 30 is
flagged. A fully covered method scores its own complexity.

Never estimate coverage or work out the score in your head: run the scripts, in
PowerShell 7 (`pwsh`). They only read the reports. Windows PowerShell 5.1 calls a
good report invalid.

```powershell
# Project-wide: every method with its score, hotspots first in data.hotspots
& "<skill-directory>/scripts/Compute-CrapScores.ps1" -CoberturaPath @(<reports of one run>) -TopN 3 -OutputFormat json-v1

# Members below the line or branch threshold
& "<skill-directory>/scripts/Extract-MethodCoverage.ps1" -CoberturaPath @(<reports of one run>) -Filter below-threshold -OutputFormat json-v1
```

Exit 0 is complete. Exit 2 is an invalid report: publish no score. Exit 3 is
partial: use only rows with a `CrapScore`, and say which rows have none. An
unknown value is never complexity 1 or coverage 0.

**One method, class or file:** run the first script and take the rows of that
target from `data.methods`; report only those.

- Match a method on `Class` plus `Method`, and on `Signature` for overloads. If
  overloads remain, list them instead of choosing one.
- An async or iterator method has no row under its own name. Its row is
  `MoveNext` in the class `<Type>.<Method>d__N` (`<Type>/<Method>d__N` from
  coverlet), with the method's name in angle brackets. Lambdas and local
  functions have separate rows too. Confirm the match by file and line range, and
  include these rows for a class target.
- A target that is still absent has no score.

**Complexity in the report counts branch outcomes**, about two for each decision,
so it is higher than a hand count, and three uncovered `if`s already pass 30. If a
row has no complexity, count by hand only from the source that the report was
collected from, label it, and do not rank it against the report's numbers.

## Answer

Give the answer in the first sentences, then at most one compact table and one to
three recommendations. For hotspots, show the top 3 by score (at most 10 unless
asked), leave out fully covered methods, and state how many more are above the
threshold. For refactoring safety, name the well-covered methods separately. Check
compiler-generated names against the source before you show them.

Write a report file only when asked, after the answer. For HTML or CSV, use
ReportGenerator if it is already installed; ask before you install it.
