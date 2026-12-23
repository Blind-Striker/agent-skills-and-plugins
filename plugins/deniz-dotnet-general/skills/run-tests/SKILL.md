---
name: run-tests
description: "Find the right .NET test command when a plain `dotnet test` is not
  enough or fails: filters (above all in TUnit and xUnit v3), TRX, dumps,
  collecting coverage, zero tests run, a rejected option, VSTest or
  Microsoft.Testing.Platform, or rerunning tests on each edit. Not for a plain
  test run, writing or debugging tests, or reading a coverage report
  (coverage-analysis)."
license: MIT
user-invocable: false
---

# Run .NET Tests

Use the repository's own test command when it has one. Otherwise run the smallest
`dotnet test` that covers the task. Do not add packages or edit `global.json` or a
project file unless the user asks: name what is missing.

## Find the mode

`dotnet test` has two modes, and the mode decides the syntax. Read `global.json`,
the test project and its `Directory.Build.props`; run `dotnet --version` if
`global.json` pins no SDK. MTP is Microsoft.Testing.Platform.

**MTP mode**: SDK 10 or later, and `global.json` contains
`"test": { "runner": "Microsoft.Testing.Platform" }`. On SDK 11 or later the
variable `DOTNET_TEST_RUNNER` overrides that file.

```shell
dotnet test --project <path> [options]     # or --solution <path>
```

A bare path and a `--` before the test options are valid here too. `--project` and
`--solution` exist only in this mode. A VSTest project in this mode is an error.

**VSTest mode**: everything else. What runs depends on the project:

| Project | Command |
|---|---|
| VSTest | `dotnet test [<path>] [options]` |
| MTP, on SDK 8 or 9, or with MTP 1.x | `dotnet test [<path>] -- [test options]`. Needs `TestingPlatformDotnetTestSupport=true`; without it a project that also has a VSTest adapter runs as VSTest, and one without an adapter runs nothing and exits with 0. A `--filter` before the `--` is ignored: the whole suite runs. |
| MTP 2.x on SDK 10 or later (current TUnit, xUnit v3 4.x, MSTest 4.x) | `dotnet test` fails with "Testing with VSTest target is no longer supported", whatever `TestingPlatformDotnetTestSupport` says. Use `dotnet run --project <path> -- [test options]`, and name the `global.json` setting above as the lasting fix. |
| Classic, not SDK-style (`packages.config`) | The repository's script, or `nuget restore`, `MSBuild.exe`, then `vstest.console.exe <dll> /TestCaseFilter:"..." /Logger:trx` in a Developer Command Prompt. Not `dotnet test`. |

A project is MTP if it uses TUnit (always), or if MSTest or NUnit sets
`EnableMSTestRunner` or `EnableNUnitRunner`. `MSTest.Sdk` is MTP unless
`UseVSTest=true`. `Microsoft.NET.Test.Sdk` decides nothing.

xUnit v3 can run on both. In MTP mode it is MTP. In VSTest mode the
`xunit.runner.visualstudio` adapter runs it as VSTest, unless
`TestingPlatformDotnetTestSupport=true`; version 4 on SDK 10 or later is the third row.
`UseMicrosoftTestingPlatformRunner` changes only what `dotnet run` accepts.

If the question is only "VSTest or MTP?", answer it and run nothing. Give the mode,
the platform that executes the tests, and the framework as separate facts, each
with the setting that decides it.

## Filter

Quote every filter.

**TUnit**: `--treenode-filter "/<assembly>/<namespace>/<class>/<test>[Property=value]"`

```text
/*/*/LoginTests/*                          one class
/*/*/(LoginTests)|(SignupTests)/*          two classes
/*/*/*/Accept_cookies                      one test
/*/*/*/*[Category!=Slow]                   by property
/*/*/*/*[(Category=Smoke)|(Priority=High)] either property
```

Write exactly one path of four segments. A fifth segment, or `|` between two whole
paths, runs the wrong tests without an error. A class is a segment, not a property:
`[Class=LoginTests]` matches nothing. TUnit has no `--filter`.

**xUnit v3 on MTP**: `--filter-class`, `--filter-method`, `--filter-namespace`,
`--filter-trait "Category=Smoke"`, and `--filter-not-class` and so on to exclude.
Names are fully qualified; `*` works at the start and the end. For one combined
expression put a slash before the trait, or nothing matches:
`--filter-query "/*/*/*LoginTests/*/[Category=Smoke]"`. Version 4 also accepts the
VSTest `--filter` below; version 3 rejects it. Started with `dotnet run`, an xUnit
project without `UseMicrosoftTestingPlatformRunner=true` takes xUnit's own options:
`-class`, `-method`, `-trait`, `-filter "<query>"`.

**MSTest and NUnit on either platform, and xUnit on VSTest**:
`--filter "<property><operator><value>"` with `=`, `!=`, `~` (contains), `!~`,
joined by `&` and `|`, for example
`--filter "FullyQualifiedName~LoginTests&TestCategory!=Slow"`. Category is
`TestCategory` in MSTest and NUnit, and the trait name in xUnit.

## Options

| Goal | VSTest | MTP |
|---|---|---|
| TRX | `--logger trx` | `--report-trx` |
| Coverage | `--collect "Code Coverage;Format=cobertura"`, or `--collect "XPlat Code Coverage"` with `coverlet.collector` | `--coverage --coverage-output-format cobertura` |
| Results folder | `--results-directory <dir>` | the same |
| Crash or hang dump | `--blame-crash`, `--blame-hang --blame-hang-timeout 5min` | `--crashdump`, `--hangdump --hangdump-timeout 5min` |
| Diagnostic log | `--diag <file>` | `--diagnostic --diagnostic-output-directory <dir>` |

Collect coverage as Cobertura: the default `.coverage` file is binary. MTP takes
these options from packages, and exit code 5 usually means that the project lacks one:
`Microsoft.Testing.Extensions.TrxReport`, `.CodeCoverage`, `.CrashDump` or
`.HangDump`. An unknown option gives the same exit code. TUnit brings the first two.

xUnit v3 writes TRX without a package: `--report-xunit-trx` on MTP. Its own runner
rejects the MTP options and takes `-result-trx <file>` (version 3: `-trx <file>`).
To use the MTP options with `dotnet run`, add
`-p:UseMicrosoftTestingPlatformRunner=true` before the `--`.

## Rerun on each edit

Only when the user asks, because it does not end by itself:
`dotnet watch --project <path> test [options]`, or, where the table above says
`dotnet run`, `dotnet watch --project <path> run -- [test options]`. It needs no
package. Do not add `Microsoft.Testing.Extensions.HotReload` to a TUnit project: its
second run fails with `ChannelClosedException`.

## Read the result

Zero tests is not a pass. MTP exits with 8, but VSTest exits with 0 and says "No
test matches", and xUnit's own runner exits with 0 and `Total: 0`. Check that
the total fits the scope you asked for. Report the command, the counts and the
first failure, and keep a failed build apart from a failed test.
