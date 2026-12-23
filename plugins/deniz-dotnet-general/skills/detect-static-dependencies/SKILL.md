---
name: detect-static-dependencies
description: "Report hard-to-test calls in C#: DateTime.Now/UtcNow, File,
  Directory, Environment, HttpClient, Console, Process, Guid, Random; or check
  that they are abstracted. Only if the request or target is clearly C#/.NET.
  Report only: no edits, no wrappers. Not for general review or writing tests.
  To add or adopt a seam, the user starts dotnet-testability."
user-invocable: false
---

# Detect static dependencies

Report the production calls that a test cannot control. Do not edit files. Keep to the path, category and exclusions that the user gave; without a path, cover all C# production code in the workspace, not only the first project.

## Find

- Search all in-scope `.cs` files, with line numbers, for the members below. Do not search for the `static` keyword: calls in lambdas, LINQ and interpolated strings do not have it. Check `using static` and aliases.
- Leave out test projects, `obj/`, `bin/` and generated code (`*.g.cs`, `*.Designer.cs`) before you count.

| Category | Members | Usual seam |
|---|---|---|
| Time | `DateTime.Now`, `UtcNow`, `Today`, `DateTimeOffset.Now`, `UtcNow`, `Task.Delay`, timed `CancellationTokenSource`, `PeriodicTimer` | `TimeProvider`: built in from .NET 8; the `Microsoft.Bcl.TimeProvider` package for .NET Framework 4.6.2+, .NET Standard 2.0 and .NET 5-7 |
| Files | `File.*`, `Directory.*`, `Path.GetTempPath`, `FileInfo` and `DirectoryInfo` I/O, `new StreamReader(path)` | `IFileSystem` from `System.IO.Abstractions`, or the repository's own store |
| Environment | `Environment.GetEnvironmentVariable`, `MachineName`, `UserName`, `CurrentDirectory`, `Exit` | A minimal interface |
| Network | `new HttpClient` and requests on a client that the class made | An injected `HttpClient`, usually from `IHttpClientFactory` (`Microsoft.Extensions.Http`) |
| Console, process | `Console.*`, `Process.Start`, `GetCurrentProcess`, `GetProcessesByName` | A minimal interface; `ILogger` if it is only logging |
| Random, identity | `new Random()`, `Random.Shared`, `Guid.NewGuid` | An injected `Random` or delegate |
| Culture | `CultureInfo.CurrentCulture`, `CurrentUICulture` | Pass the culture |

## Decide what counts

- Each match is only a candidate. For an instance call, trace where the receiver comes from: a dependency from a constructor, parameter, property or DI can already be replaced, a concrete `HttpClient` included. Do not count it.
- Count what the call touches, not whether it is static: `new FileInfo(path).LastWriteTimeUtc` counts under Files.
- Pure helpers do not count: `Path.Combine`, `Math.*`, `string.*`, `JsonSerializer` with fixed options.
- Two clock reads in one operation are two sites and can drift apart. Say so, but as a separate behavior change: a migration keeps each read.

## Report

Make one list with one row for each site: category, member, `file:line`, seam. Take every total from that list, so that all totals agree. Keep files scanned, files affected and call sites apart. If a file could not be read, name it and do not count it as scanned.

For a narrow question, give the sites and their count. For a full audit, add totals for each category, member and file, and what to do first, in one or two lines. With no sites left, report zero and the seams that you found.

If the user wants a change, name `/deniz-dotnet-general:dotnet-testability`, which the user starts.
