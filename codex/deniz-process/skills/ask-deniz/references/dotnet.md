# ask-deniz: .NET, Aspire, and Akka.NET routes

Read this file only for .NET work. Each section applies only when its named Module is installed;
the availability rules in ask-deniz's "Optional Modules" section apply to every route here.

## .NET work: General

Applies only when the `deniz-dotnet-general` Module is installed.

Pick by the requested outcome, not by how many files exist. These clusters map the entire Module;
bold pointers are user-started ceremonies, while the reference skills support authorized work.

| Situation | Route and boundary |
|---|---|
| New C# code or a public API | `$deniz-dotnet-general:modern-csharp-coding-standards` for idioms; `$deniz-dotnet-general:api-design` for extend-only API and wire compatibility. For behavior-preserving changes use `$deniz-dotnet-general:csharp-refactoring`, not idioms that change equality or copying. Before changing code whose callers you do not control (a shipped library, PublicAPI files, multiple target frameworks, `InternalsVisibleTo`, generated partials), `$deniz-dotnet-general:dotnet-breaking-changes` owns the compatibility decisions. Code that targets `net11.0` or uses a C# 15 feature (unions, closed hierarchies, collection expression arguments, extension indexers, labeled `break`/`continue`) adds `$deniz-dotnet-general:csharp-15`. |
| Concurrency or reactive events | `$deniz-dotnet-general:csharp-concurrency-patterns` chooses the abstraction; `$deniz-dotnet-general:r3-reactive-extensions` covers R3 event streams rather than ordinary request/response I/O. |
| Serialization | `$deniz-dotnet-general:serialization` chooses formats and wire evolution; use `$deniz-dotnet-general:snapshot-testing` for human-reviewed output baselines, not email authoring. |
| Service composition | `$deniz-dotnet-general:dependency-injection-patterns` groups registrations; `$deniz-dotnet-general:microsoft-extensions-configuration` handles Options and validation. |
| Database access | `$deniz-dotnet-general:efcore-patterns` owns EF usage; `$deniz-dotnet-general:database-performance` spans EF/Dapper data-access and SQL performance. |
| Web endpoints or telemetry | `$deniz-dotnet-general:dotnet-webapi` handles HTTP/OpenAPI endpoints, not Blazor or EF queries; `$deniz-dotnet-general:opentelemetry-net-instrumentation` instruments .NET. Keep an existing composition-root exporter, including Aspire ServiceDefaults, rather than adding a duplicate. |
| Nullable code or adoption | `$deniz-dotnet-general:csharp-nullable-reference-types` applies when NRT is already enabled. **`$deniz-dotnet-general:migrate-nullable-references`** enables it or migrates a systematic warning set. |
| Publish AOT/trimmed, or adopt library compatibility | `$deniz-dotnet-general:aot-trimming` turns on an app's PublishAot/PublishTrimmed and handles code-in-scope warnings. **`$deniz-dotnet-general:dotnet-aot-compat`** is the separate existing-library adoption/project-wide IL-warning ceremony; it does not publish binaries. |
| Repo layout, packages, or tools | `$deniz-dotnet-general:dotnet-project-structure`, `$deniz-dotnet-general:package-management`, and `$deniz-dotnet-general:dotnet-local-tools` cover daily conventions. New solutions may start with CPM; **`$deniz-dotnet-general:convert-to-cpm`** converts existing projects. A package update alone does not authorize conversion. |
| SDK container images | `$deniz-dotnet-general:sdk-container-publishing` covers PublishContainer/CI, not Dockerfiles, Aspire AppHost deploys, or containers used in tests. |
| Failed/slow build or build XML review | `$deniz-dotnet-general:msbuild` is the entry: diagnose, capture a binlog and read it (binlog server or replay), or report review findings. Working legacy-project conversion is a different job: `$deniz-dotnet-general:msbuild-modernization`. A binlog MCP server that will not start is **`$deniz-dotnet-general:troubleshoot-binlog-mcp`**, which the user starts. |
| MSBuild specialists | `$deniz-dotnet-general:directory-build-organization` for shared-file layering; `$deniz-dotnet-general:property-patterns` for concrete property defects; `$deniz-dotnet-general:item-management` for item semantics; `$deniz-dotnet-general:including-generated-files` for physical artifacts missing from compilation/output. |
| Targets, scheduling, or output clashes | `$deniz-dotnet-general:target-authoring` writes/fixes target chains and Inputs/Outputs; `$deniz-dotnet-general:build-parallelism` needs multiple project files; `$deniz-dotnet-general:check-bin-obj-clash` diagnoses shared paths, not locks held by a running app. `$deniz-dotnet-general:find-repeated-work-within-one-build` counts work repeated inside one build; `$deniz-dotnet-general:eliminate-redundant-restores` removes restores repeated across the steps of a multi-step build. |
| Write or strengthen tests | **`$deniz-dotnet-general:code-testing`** scopes the test-writing ceremony; it does not repair flaky/failing tests. `$deniz-dotnet-general:writing-tunit-tests` supplies TUnit API/syntax, and `$deniz-dotnet-general:cscheck` supplies property/model/Spec tests. Repair goes to the Process debugging route above. |
| Run tests, identify a runner, or rerun on edit | `$deniz-dotnet-general:run-tests` owns exact commands and filters; `$deniz-dotnet-general:platform-detection` identifies only; `$deniz-dotnet-general:mtp-hot-reload` handles explicitly requested MTP console hot reload, not IDE Test Explorer. `$deniz-dotnet-general:filter-syntax` is their consumer-only filter reference, not a separate ceremony. |
| Review test quality or behavioral gaps | `$deniz-dotnet-general:test-anti-patterns` reports pragmatic test problems; `$deniz-dotnet-general:test-gap-analysis` reports production changes the assertions would miss; `$deniz-dotnet-general:test-value-evidence` proves whether tests catch an identified fix or feature. The first two are report-only and consume `$deniz-dotnet-general:test-analysis-extensions`; do not turn the helper into a standalone audit. |
| Coverage evidence or CRAP | `$deniz-dotnet-general:coverage-analysis` needs supplied coverage, an explicit collection request, or an explicit CRAP request. It is not a substitute for behavioral gap analysis. |
| Integration or UI tests | `$deniz-dotnet-general:testcontainers-integration-tests` provides real infrastructure without an Aspire AppHost; `$deniz-dotnet-general:playwright-blazor-testing` covers Blazor UI testing, not Blazor authoring. Existing TUnit projects stay on TUnit. |
| Hard-to-test static dependencies | `$deniz-dotnet-general:detect-static-dependencies` reports C#/.NET obstacles without edits. **`$deniz-dotnet-general:generate-testability-wrappers`** creates a missing seam; **`$deniz-dotnet-general:migrate-static-to-wrapper`** is a separately started bounded migration to that abstraction. Never automatically chain the two ceremonies. |
| Performance code review, measurement, or tuning | `$deniz-dotnet-general:analyzing-dotnet-performance` scans .NET code on a perf-audit request; `$deniz-dotnet-general:microbenchmarking` measures with BenchmarkDotNet; `$deniz-dotnet-general:vectorization` authors/reviews SIMD specifically; `$deniz-dotnet-general:blazing-fast-dotnet` tunes a running workload: profiling with counters, traces, and `perf`, JIT codegen, runtime/GC/ThreadPool knobs, contention, and ASP.NET Core and NativeAOT settings. |
| Production diagnostic artifacts | **`$deniz-dotnet-general:dotnet-trace-collect`** selects collection tools and captures performance evidence; **`$deniz-dotnet-general:dump-collect`** collects modern .NET crash dumps. Neither performs analysis of the collected files. |
| Focused language/runtime work | `$deniz-dotnet-general:csharp-scripts` needs an explicit request for C# without a project; `$deniz-dotnet-general:dotnet-pinvoke` handles native interop; `$deniz-dotnet-general:csharp-unsafe-code` writes, reviews or migrates other unsafe code; `$deniz-dotnet-general:ilspy-decompile` inspects compiled assemblies; `$deniz-dotnet-general:process-api-net11` covers the .NET 11 Process APIs and `$deniz-dotnet-general:system-text-json-net11` the .NET 11 System.Text.Json additions. **`$deniz-dotnet-general:migrate-dotnet10-to-dotnet11`** upgrades a `net10.0` project or solution to `net11.0`. |
| Linux/WSL HTTPS trust or old thread aborts | `$deniz-dotnet-general:dotnet-devcert-trust` repairs the exact dev-cert trust error. **`$deniz-dotnet-general:thread-abort-migration`** replaces owned Thread.Abort patterns when moving to modern .NET, not every Thread API. |
| LLM change guardrail | `$deniz-dotnet-general:dotnet-slopwatch` runs after .NET code changes. Baseline/tool installation still needs the skill's own approval; the audit does not authorize approving its own baseline. `$deniz-dotnet-general:dotnet-walls` supplies pinned, ephemeral analyzer, format and clone gates when the user or a brief asks for them in a repository without its own. |

For delegated Roslyn incremental-generator diagnosis/design, the Module also supplies
`roslyn-incremental-generator-specialist`: an agent in Claude Code, OpenCode, and Antigravity. In Codex, it is a skill.
Use the specialist surface the harness actually offers, not a fabricated slash command.

## Aspire work

Applies only when the `deniz-dotnet-aspire` Module is installed.

Start AppHost/CLI work through `$deniz-dotnet-aspire:aspire`. Its downstream workflows are `aspire-init`
(no AppHost, skeleton), `aspireify` (resource wiring and TS toolchains), `aspire-orchestration`
(lifecycle and CLI migration), `aspire-deployment`, `aspire-monitoring`, and `aspire-terminals`
(terminal authoring and automation). Let that router choose
the workflow; these descriptive names are not direct-load instructions. Ordinary build/test work
is not an Aspire lifecycle request.

**`$deniz-dotnet-aspire:aspire-project-v2-migration`** is the user-started Project v2 resource rewrite, not CLI
entry-point migration. The additional specialists are `$deniz-dotnet-aspire:aspire-integration-testing`
for Aspire.Hosting.Testing and `$deniz-dotnet-aspire:aspire-service-defaults` for customizing the shared
project; a missing ServiceDefaults project comes from wiring or the installed template, not by hand.

## Akka.NET work

Applies only when the `deniz-dotnet-akka` Module is installed.

`$deniz-dotnet-akka:akka-net-best-practices` supplies actor-system design rules;
`$deniz-dotnet-akka:akka-hosting-actor-patterns` covers Hosting/entity actors and local/cluster seams;
`$deniz-dotnet-akka:akka-net-management` covers discovery/bootstrap/health;
`$deniz-dotnet-akka:akka-net-testing-patterns` covers actor tests; and
`$deniz-dotnet-akka:akka-net-aspire-configuration` owns the Akka/Aspire cookbook. For delegated diagnosis,
`akka-net-specialist` is the Module's agent in Claude Code, OpenCode, and Antigravity. In Codex, it is a skill. Use the
actual specialist surface rather than a fake slash command.
