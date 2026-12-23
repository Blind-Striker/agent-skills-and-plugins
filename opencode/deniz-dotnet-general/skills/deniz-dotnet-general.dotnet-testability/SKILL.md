---
name: deniz-dotnet-general.dotnet-testability
description: "Make named C#/.NET calls testable: add or adopt a seam
  (TimeProvider, IFileSystem, IHttpClientFactory, a minimal wrapper, an
  AsyncLocal override for a static API), or replace static calls with a seam the
  project already has. Edits production code; the user starts it. Not for calls
  that already use an injected dependency, or for a list of such calls
  (detect-static-dependencies)."
metadata:
  opencode/autoinvoke: false
---

# .NET Testability

Remove a specific obstacle to deterministic C# tests without changing unrelated production behavior.

## Boundaries

- **C# only.** Confirm that the requested scope contains relevant C# code. An unrelated C# project in a mixed-language workspace does not qualify a non-C# target.
- **Only the calls and files the user named.** Wrap only members that they use. List other hard-to-test calls that you see; do not change them.
- **One workflow per run.** Never go on from one reference to the other. Name the next step and let the user ask for it.
- **Tests only on request.** Update existing tests that the change breaks. Write a new test, or add a test package or project, only if the user asked for tests. Then use the test project's own framework; the examples use xUnit assertions.
- **No second seam.** If the target call already uses a dependency supplied by a caller or DI, stop without edits and say so. An injected concrete `HttpClient` is testable via a controlled handler.
- **Ignore generated code.** Never scan or edit `*.g.cs`, `*.Designer.cs`, generated outputs, `obj/`, or `bin/`.

## Intent → Reference

Read only the first matching workflow. Select by the requested deliverable, not by the API name.

| Intent | Reference |
|---|---|
| Mechanically replace scoped static calls with a named or existing seam and wire real callers; stop if the named abstraction is unavailable | [references/migrate-static-to-wrapper.md](references/migrate-static-to-wrapper.md) |
| Deliver a seam: choose, create, or adopt one with default wiring or a signature-preserving override | [references/generate-testability-wrappers.md](references/generate-testability-wrappers.md) |

## Workflow

1. Locate the narrowest requested production scope. Trace how the dependency enters the target before assuming it needs a seam. Apply the boundaries above before reading a reference.
2. Follow the selected reference. If it is unavailable, state which workflow is blocked; do not substitute a different workflow.
3. If editing, preserve signatures unless an API change is authorized, and preserve behavior, including the exact number, order, and location of reads. Never hoist or combine reads in a mechanical refactor. Preserve values and `DateTimeKind`, never using `.DateTime` to replace a UTC or local read:

   ```csharp
   var utcNow = timeProvider.GetUtcNow().UtcDateTime;       // DateTime.UtcNow
   var localNow = timeProvider.GetLocalNow().LocalDateTime; // DateTime.Now
   ```

   `LocalDateTime` uses the machine's time zone, not the fake's. In a test of local time or `Today`, pin the fake to a local instant, or the date can differ on another machine: `new DateTimeOffset(new DateTime(2026, 1, 15, 23, 30, 0, DateTimeKind.Local))`.

   Do not wrap delays. On .NET 8+: `Task.Delay(delay, timeProvider, token)`, `new CancellationTokenSource(delay, timeProvider)`, `new PeriodicTimer(period, timeProvider)`. Below .NET 8, `Microsoft.Bcl.TimeProvider` has `timeProvider.Delay(delay, token)` and `timeProvider.CreateCancellationTokenSource(delay)`, and nothing for `PeriodicTimer`. In a multi-target project, reference that package only for targets below `net8.0`.

4. If editing, verify affected production paths: host registration (such as `Program.cs` or its registration extension), factories, manual `new` sites, or the real default behind a static API. An instantiable class does not need a DI container to receive a dependency. Build affected code and run the narrowest applicable tests. Prefer the repository's documented test command. Otherwise, where `dotnet test` is valid, use `dotnet test <affected-test-project.csproj>` in VSTest command mode or `dotnet test --project <affected-test-project.csproj>` in native Microsoft.Testing.Platform mode. If the command is still unclear, load the `deniz-dotnet-general.run-tests` skill. Report what actually ran and passed, or name the blocker.
