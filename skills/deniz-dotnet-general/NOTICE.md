# Notices for original skills in this module

`assembleItems` copies only declared directories out of `skills/<module>/`, so this file stays in
the repository and never ships. It records where an original skill's material came from when that
is worth knowing.

## writing-tunit-tests

The topic outline — setup, test shape, assertions, data-driven cases, lifecycle, parallelism,
control attributes, migration table — was suggested by `skills/csharp-tunit` in
[github/awesome-copilot](https://github.com/github/awesome-copilot) (MIT).

No text was taken from it, and that turned out to matter. Checking its claims against the TUnit
documentation found six that would have produced code that does not compile or does not mean what it
says: `[MethodData]` for `[MethodDataSource]`; `[ClassData]` for `[ClassDataSource<T>]`, which is a
shared fixture rather than a row provider; a non-existent `ITestDataSource`, which is an MSTest
type; `[ParallelLimit<T>]` for `[ParallelLimiter<T>]`; a fluent `ThrowsAsync<T>()` that does not
exist; and the claim that tests in one class run sequentially, which is an xUnit assumption and the
opposite of what TUnit does.

The content here is written from <https://tunit.dev/docs>, with the framework comparisons and
migration mapping from that site's own comparison and migration pages.

## run-tests

Written in this repository's own words. The starting point was the `dotnet-test` plugin of
[dotnet/skills](https://github.com/dotnet/skills) (MIT); the commands and filters were then run on
.NET SDK 10 and 11, and several of upstream's statements were corrected.

## detect-static-dependencies

Shortened and corrected from `references/detect-static-dependencies.md` in the `dotnet-testability`
skill of [dotnet/skills](https://github.com/dotnet/skills), Copyright (c) .NET Foundation and
Contributors, MIT. The license ships with this Module.
