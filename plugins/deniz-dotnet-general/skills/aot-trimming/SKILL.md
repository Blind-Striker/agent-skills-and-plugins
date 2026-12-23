---
name: aot-trimming
description: "Turn on PublishAot/PublishTrimmed in any .NET app; write or review
  trim/AOT-safe code and its IL warnings. Not for existing-library adoption or
  project-wide IL-warning migration: user-invoked dotnet-aot-compat."
user-invocable: false
---

# .NET Trimming and Native AOT

This skill assumes trim/AOT analysis is already in effect for the code in scope, or that you are
turning on `PublishAot` or `PublishTrimmed` in an app. To adopt `IsTrimmable` or `IsAotCompatible` in
an existing library, or for a systematic migration of a project-wide IL-warning list, ask the user to
invoke `/deniz-dotnet-general:dotnet-aot-compat`; do not perform that work through this skill.

## When to Use

- Turning on `PublishAot` or `PublishTrimmed` in an app, new or existing
- Resolving the `IL2xxx` (trimming) and `IL3xxx` (AOT/single-file) warnings raised by the code you are writing or changing
- Making reflection-heavy code trimming-safe
- Replacing runtime reflection, assembly scanning, or `Reflection.Emit` with compile-time alternatives
- Reviewing a codebase or PR for trimming/AOT compatibility, including generated interceptors and analyzer suppressors
- Designing public APIs that must carry trimming annotations

## Core Goals

- Produce code that survives the linker's reachability analysis and runs under Native AOT (no JIT).
- Express what the compiler cannot see — which members reflection needs — using the trimming attributes.
- Keep trimming-safe and trimming-unsafe code separated so unsafe paths are explicit and contained.

## Core Model

### Trimming vs Native AOT

- **Trimming** (`PublishTrimmed`) runs ILLink reachability analysis: only statically reachable code is kept. Reflection the analyzer cannot see is trimmed away and produces warnings.
- **Native AOT** (`PublishAot`) makes trimming mandatory and removes the JIT. `Reflection.Emit` is unsupported, constructing *unknown* generic instantiations at runtime is not guaranteed, `Expression.Compile()` may fall back to interpretation, and reflection works only over members the linker preserved.
- Both run the same static analysis:
  - `IL2xxx` — trimming warnings: `RequiresUnreferencedCode` propagation + `DynamicallyAccessedMembers` dataflow.
  - `IL3xxx` — AOT and single-file warnings: `RequiresDynamicCode` / `RequiresAssemblyFiles`.

A library can be trimmable but **not** AOT-compatible (it uses `Reflection.Emit`, which trimming tolerates but AOT does not).

### The two problems to solve

1. **Unseen reflection** (trimming): the linker removes a member or type you load by name, or reach through `typeof(T)` in a generic method.
2. **Dynamic code generation** (AOT): the JIT is gone, so `Reflection.Emit` is unsupported and constructing *unknown* generic instantiations is not guaranteed.

Both are solved the same way: make the required members *statically visible* to the analyzer, or remove the need for reflection entirely.

### Reflection is not the enemy

Reflection is a legitimate technique and is completely fine in ordinary JIT applications — you need none of this there. The trimming attributes exist to *allow* reflection under trimming/AOT, not to forbid it: annotate what reflection needs, and the linker keeps it. Reach for source generators, `[UnsafeAccessor]`, or capability gating only when you want a specific reflective surface removed or contained (for example, a public registration API you do not want to ship with `[RequiresUnreferencedCode]`).

## Project Configuration

Declare the library properties only on a **new** library you are creating; adopting them in an
existing library is the job of the manual ceremony named above. An app may turn on `PublishTrimmed` or
`PublishAot` whether it is new or existing. When its publish raises a project-wide warning list rather
than warnings in the code you are changing, migrating that list is the manual ceremony's job. For
existing code, confirm what the project already declares before applying this guidance.

For a new **library**, declare compatibility so the analyzers surface warnings and consumers know:

```xml
<PropertyGroup>
  <!-- Trim-compatible: enables trim warnings. -->
  <IsTrimmable>true</IsTrimmable>

  <!-- AOT-compatible: implies IsTrimmable + EnableTrimAnalyzer + EnableSingleFileAnalyzer + EnableAotAnalyzer. -->
  <IsAotCompatible Condition="$([MSBuild]::IsTargetFrameworkCompatible('$(TargetFramework)', 'net8.0'))">true</IsAotCompatible>
</PropertyGroup>
```

For an **application**, new or existing, publish trimmed or AOT:

```xml
<PropertyGroup>
  <PublishTrimmed>true</PublishTrimmed>
  <!-- or -->
  <PublishAot>true</PublishAot>
</PropertyGroup>
```

Verify by actually publishing — a trimmed/AOT app must produce zero warnings:

```bash
dotnet publish -c Release -r <rid> -p:PublishTrimmed=true
dotnet publish -c Release -r <rid> -p:PublishAot=true
```

A **test app** that roots the library is the standard way to validate a library:

```xml
<PropertyGroup>
  <PublishTrimmed>true</PublishTrimmed>
</PropertyGroup>
<ItemGroup>
  <ProjectReference Include="..\MyLibrary\MyLibrary.csproj" />
  <TrimmerRootAssembly Include="MyLibrary" />
</ItemGroup>
```

This fixture analyzes every path of the library. A `ProjectReference` does not import the library's packaged `buildTransitive` targets, so to test feature-switch defaults and verify that guarded code is removed, reference the packed package instead (see [feature-switch-guards-reference.md](feature-switch-guards-reference.md#verifying-that-guarded-code-is-removed)).

See [aot-trimming-playbook-reference.md](aot-trimming-playbook-reference.md) for the full property table and feature switches.

## The Attribute Model

These live in `System.Diagnostics.CodeAnalysis`. See [trimming-attributes-reference.md](trimming-attributes-reference.md) for the full catalog with exact signatures, warning codes, and rules.

- `[RequiresUnreferencedCode(message)]` — marks code that needs members the linker cannot see. Suppresses warnings *inside*; emits `IL2026` at every call site.
- `[RequiresDynamicCode(message)]` — marks code that needs a JIT (emitting, dynamic). Emits `IL3050` at call sites.
- `[DynamicallyAccessedMembers(memberTypes)]` — declares which members of a `Type`/`string` must be preserved. Flows *backward* from the reflection site to the `Type` source. Scope it (and the other attributes) to a single accessor by placing the attribute directly on the accessor, or with the `[method:]`, `[field:]`, or `[return:]` targets.
- `[UnconditionalSuppressMessage(category, checkId, Justification = "...")]` — last-resort, IL-persisted suppression; must carry a justification and a real invariant.
- `[DynamicDependency("Member", typeof(T))]` — keeps named members but does **not** silence warnings.
- `[FeatureSwitchDefinition]` + `[FeatureGuard(typeof(RequiresUnreferencedCodeAttribute))]` — turn a library feature switch into a guard: calls to `[RequiresUnreferencedCode]` members inside it do not warn, and the linker removes them when the switch is `false`.

Choose the narrowest `DynamicallyAccessedMemberTypes` for the reflection you actually perform:

| Reflection | Member type |
| --- | --- |
| `Activator.CreateInstance<T>()`, `new T()`, `Activator.CreateInstance(type)` | `PublicParameterlessConstructor` |
| DI activation (`ActivatorUtilities.CreateFactory<T>`) | `PublicConstructors` |
| Explicit non-public activation | `NonPublicConstructors` |
| `type.GetInterfaces()` | `Interfaces` |
| `type.GetMethods()` | `PublicMethods` (add `NonPublicMethods` when needed) |
| `type.GetProperties()` | `PublicProperties` |
| `type.GetFields()` | `PublicFields` |
| `type.GetNestedTypes()` | `PublicNestedTypes` |

## The Pattern Playbook (selection)

First decide whether the code must be trimming/AOT safe at all. A plain JIT app or library needs none of this — reflection is fine there. Only when you or a consumer publish trimmed/AOT does reflection need to become visible to the linker.

The goal is never "remove all reflection"; it is *make the reflection statically visible* so the linker keeps what it needs. Choose per call site:

- **Keep the reflection and annotate it** — the common case. Put `[DynamicallyAccessedMembers(...)]` on the `Type`/`string` source and propagate it through the chain; mark entry points `[RequiresUnreferencedCode]`/`[RequiresDynamicCode]`. The attributes exist precisely to let reflection work under trimming. See [trimming-attributes-reference.md](trimming-attributes-reference.md).

- **Replace the reflection with a compile-time alternative** — when you want a reflective surface gone (for example, a public registration API you do not want to ship with `[RequiresUnreferencedCode]`). A **source generator** emits direct type references (marker attribute → generated registration); `[UnsafeAccessor]` replaces `FieldInfo`/`MethodInfo`/`ConstructorInfo`. See [aot-trimming-playbook-reference.md](aot-trimming-playbook-reference.md#source-generators-and-compile-time-registration) and [aot-trimming-playbook-reference.md](aot-trimming-playbook-reference.md#unsafe-accessors-for-non-public-members).

- **Isolate a whole dynamic path** — when a path is inherently dynamic (emitting proxies, loading plugins by name), move it behind a boundary and provide a trimming-safe alternative. Select it with `RuntimeFeature.IsDynamicCodeSupported` for dynamic code, and with a library feature switch carrying `[FeatureGuard]` for trimming — `IsDynamicCodeSupported` is `true` in a trimmed JIT app. See [aot-trimming-playbook-reference.md](aot-trimming-playbook-reference.md#trimming-safe-islands) and [feature-switch-guards-reference.md](feature-switch-guards-reference.md).

- **Gate reflection-based library features with one switch** — when a library scans assemblies, loads types by name, or generates code on its own, declare a positive switch with `[FeatureSwitchDefinition]` and `[FeatureGuard(typeof(RequiresUnreferencedCodeAttribute))]`, have the package's build targets set it to `false` for trimmed and AOT executables, and call the `[RequiresUnreferencedCode]` members only inside `if (Switch)`. The linker removes them, and no call-site `IL2026` suppressions remain. The switch adds a public setting, and a call can fail when it is off, so propose it and add it only when the user agrees. See [feature-switch-guards-reference.md](feature-switch-guards-reference.md).

- **Suppress only as a last resort** — a single `[UnconditionalSuppressMessage(...)]` at an invariant-proven leaf, with a `Justification`. Never `#pragma` for `IL2xxx`/`IL3xxx` warnings the linker evaluates (not persisted in IL); the analyzer-only `IL4000` on a feature guard is the exception.

Inside the `/deniz-dotnet-general:dotnet-aot-compat` ceremony, its no-suppression rule governs and covers
`IL4000` too, so do not introduce a feature guard there. Outside it, a justified leaf
`[UnconditionalSuppressMessage]` with a proven invariant and a `Justification` is allowed.

See [aot-trimming-playbook-reference.md](aot-trimming-playbook-reference.md) for the full playbook, including object-overload → generic-overload redirects, generated-interception suppressors, intentional scanning boundaries, and migration analyzers.

## Reference Files

- [feature-switch-guards-reference.md](feature-switch-guards-reference.md): Feature switches as trimming guards — `[FeatureSwitchDefinition]` + `[FeatureGuard]`, `IL4000`, build-targets defaults, the guard shapes the linker removes, design rules, older target frameworks, and verifying that guarded code is removed from published output.

- [trimming-attributes-reference.md](trimming-attributes-reference.md): The complete attribute catalog — `RequiresUnreferencedCode`, `RequiresDynamicCode`, `DynamicallyAccessedMembers` (full `DynamicallyAccessedMemberTypes` list), `UnconditionalSuppressMessage`, `DynamicDependency` — each with intent, exact signature, and rules, plus the `IL2xxx`/`IL3xxx` warning-code table.
- [aot-trimming-playbook-reference.md](aot-trimming-playbook-reference.md): The full pattern playbook — source generators vs reflection, trimming-safe islands and capability guards, separating safe/unsafe code, System.Text.Json source generation, object-overload → generic-overload redirects with `[OverloadResolutionPriority]` and opt-in analyzers, migration analyzers, known gotchas, and the full generation checklist.

## Generation Checklist (Summary)

1. **Project** — trim/AOT analysis is already in effect for the code in scope, or you are creating a new library that declares `IsTrimmable`/`IsAotCompatible`, or turning on `PublishTrimmed`/`PublishAot` in an app; otherwise route the user to the manual ceremony. Zero warnings on publish.
2. **Make reflection visible (or replace it)** — annotate the reflection you keep (`DynamicallyAccessedMembers`/`RequiresUnreferencedCode`/`RequiresDynamicCode`); replace it with source generators, generic (`typeof(T)`) APIs, or `[UnsafeAccessor]` only where you want the reflective surface gone.
3. **Annotate** — narrowest `DynamicallyAccessedMembers` on every `Type`/`string` source; propagate through the chain; `[RequiresUnreferencedCode]`/`[RequiresDynamicCode]` on unsafe entry points.
4. **Isolate** — keep unsafe reflective/emit code behind a boundary; gate *dynamic-code* paths with `RuntimeFeature.IsDynamicCodeSupported`, and separate *trimming* paths with annotations or, where a library reflects on its own, a `[FeatureGuard]` feature switch that the build turns off for trimmed apps.
5. **Suppress** — only with `[UnconditionalSuppressMessage]` + justification at invariant-proven leaves; never `#pragma`/`SuppressMessage` for `IL2xxx`/`IL3xxx` warnings (the analyzer-only `IL4000` on a feature guard is the exception).
6. **Verify** — a clean build is not a clean publish: publish trimmed and AOT with the defaults and confirm zero `IL` warnings. Only when you added a feature switch: in an unrooted trimmed publish, confirm guarded members are absent from the managed output; in an opt-in publish, expect them kept with `IL2026` at the guarded call sites.

## References

- [Trimming options](https://learn.microsoft.com/dotnet/core/deploying/trimming/trimming-options)
- [Prepare .NET libraries for trimming](https://learn.microsoft.com/dotnet/core/deploying/trimming/prepare-libraries-for-trimming)
- [Introduction to trim warnings](https://learn.microsoft.com/dotnet/core/deploying/trimming/fixing-warnings)
- [Native AOT deployment](https://learn.microsoft.com/dotnet/core/deploying/native-aot/)
- [ILLink error codes](https://github.com/dotnet/runtime/blob/main/docs/tools/illink/error-codes.md)
- [Feature checks the trimming tools understand](https://github.com/dotnet/runtime/blob/main/docs/design/tools/illink/feature-checks.md)
- [FeatureGuardAttribute](https://learn.microsoft.com/dotnet/api/system.diagnostics.codeanalysis.featureguardattribute)
- [FeatureSwitchDefinitionAttribute](https://learn.microsoft.com/dotnet/api/system.diagnostics.codeanalysis.featureswitchdefinitionattribute)
