---
name: msbuild
description: Investigate MSBuild failures and slow builds, capture or replay
  .binlog files, and review build XML, imports and hooks, even without a
  checkout. Use for failing dotnet build/restore/pack/publish, slow or no-change
  builds, and targets that rerun, skip or leave stale outputs. Not for a build
  that only verifies a change, failing tests, SDK-style conversion, framework
  upgrades or runtime profiling.
license: MIT
user-invocable: false
---

# MSBuild build troubleshooting

This skill does not apply to ordinary code or test fixes: build and test those normally.
Start from the failing command, error, or log and investigate only what the error points to;
ask only for consequential facts you cannot discover. For advice on supplied XML, logs, or
measurements, answer from them when they settle the question: no checkout discovery, commands,
or invented verification.
A review or audit only reports its findings; edit files only when the user asks for fixes.
References are files next to this skill, not skills; read one only when its symptom below
matches an unresolved question. If a read fails, report the reduced coverage; do not search
other checkouts or work around a denial.

## Binlog-first workflow

1. **Existing `.binlog`:** analyze it before rebuilding. Recorded paths do not prove a local checkout.
2. **No log, evidence needed:** rerun the exact failing command once with an unused
   workspace-relative `"-bl:<name>.binlog"` appended; keep its working directory, target,
   configuration, framework, and properties. Record the exit code and confirm the log is nonempty.
   For a capture-only request, report the path and exit code, then stop.
3. **Analyze:** prefer the binlog MCP tools when available (overview and errors, then targeted
   searches); otherwise replay it with MSBuild. Never read a `.binlog` as text. A successful
   replay or query is not the recorded build's result.
4. **Diagnose:** tie each error to its project instance, target, and task; separate root causes
   from cascading failures; check the values the failing task actually saw.
5. **Repair and confirm:** make the smallest fix, then rerun the original failing command and
   check affected dependents. With only a log, propose the fix and say it was not applied or
   rebuilt. Do not clean outputs/caches, change SDKs, or disable diagnostics as generic fixes,
   or widen a targeted fix into solution-wide cleanup.

Report the cause, the minimal change (or none), and which checks passed, failed, or were not run.
Separate recorded facts from hypotheses; name missing evidence instead of assuming it.

## Performance advice from supplied measurements

When only advice is requested, answer from the supplied numbers and this table: no reference
reads, file inspection, commands, cache clearing, or stopping shared build servers.

| Evidence | Verdict and next step |
| --- | --- |
| A parent target's total (for example `ResolveProjectReferences`) exceeds wall time | Parallel totals overlap (concurrent work or dependency waits); they prove neither exclusive cost nor CPU use. Keep references and parallelism. Diagnose waits only from timeline evidence: follow it to the dependency task consumers wait on (for `Csc`: inputs, analyzers/generators, whether compilation was expected), name the missing detail, and validate changes with equivalent successful builds and outputs. |
| Commands, restore policy, Build/Rebuild, or starting states differ | Reject attribution to the setting, not a possible gain. Give one two-arm plan: the full original command, restore policy, configuration, and starting state in both arms; only `<setting>` old versus new differs (keep placeholders if unnamed). Alternate runs; compare medians, ranges, and outputs; scope to that workload. |
| Repeated, alternated, matched successful runs with matching outputs | Accept the improvement for that workload: `100 * (old - new) / old` on the same statistic. Report sample count and ranges, then limits (small sample, one workload/machine/SDK); no checkout is needed to acknowledge it. |

## Symptom -> specialist skill

When a row matches, load that skill instead of a reference below. For stale outputs or incorrect skips, read the references first.

| Symptom | Skill |
| --- | --- |
| Outputs locked or overwritten across projects, TFMs, or RIDs: "file already exists", "being used by another process", passes on retry | Load the `deniz-dotnet-general:check-bin-obj-clash` skill |
| A generated file missing from compilation or output | Load the `deniz-dotnet-general:including-generated-files` skill |
| A property: condition, default, overwritten value, OS/TFM check, path | Load the `deniz-dotnet-general:property-patterns` skill |
| An item: `Include`, `Remove`, `Update`, metadata, batching, duplicates | Load the `deniz-dotnet-general:item-management` skill |
| Writing or fixing a custom target: `Inputs`/`Outputs`, order, `$(XxxDependsOn)`, `Returns` | Load the `deniz-dotnet-general:target-authoring` skill |
| Shared settings across projects, or `Directory.Build.*` layering | Load the `deniz-dotnet-general:directory-build-organization` skill |
| `-m` does not scale, idle nodes, or a serial `ProjectReference` chain | Load the `deniz-dotnet-general:build-parallelism` skill |
| One invocation repeats a task, `Exec`, or project build | Load the `deniz-dotnet-general:find-repeated-work-within-one-build` skill |
| Several script or CI steps each restore, or NETSDK1004/NETSDK1047 after `--no-restore` | Load the `deniz-dotnet-general:eliminate-redundant-restores` skill |
| A requested conversion to SDK style or from `packages.config` | Load the `deniz-dotnet-general:msbuild-modernization` skill |

## Symptom -> reference

| Symptom | Read |
| --- | --- |
| Capture wrappers, `{}` names, test runners, privacy; replay commands, replayed text | [binlog-generation](references/binlog-generation.md), [binlog-failure-analysis](references/binlog-failure-analysis.md) |
| Wrong conditions, items, properties, or output paths | [msbuild-antipatterns](references/msbuild-antipatterns.md) |
| Reviewing or editing build files: evaluation order, imports, hooks, NuGet `build`/`buildTransitive` packing | [authoring-review](references/authoring-review.md), [extension-points](references/extension-points.md) |
| Stale outputs, incorrect skips, `Inputs`/`Outputs`, generated files | [incremental-repair](references/incremental-repair.md), then [incremental-build](references/incremental-build.md) |
| Checks that add, delete, empty, or retime inputs, or delete `obj`/outputs | [scratch-copy-verification](references/scratch-copy-verification.md) |
| Optimizing a slow build or evaluation, or running a timing experiment | [build-performance](references/build-performance.md) |
| Copy-to-output I/O, unchanged copies, modified destinations | [copy-to-output-directory](references/copy-to-output-directory.md) |
