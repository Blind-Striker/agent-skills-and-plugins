---
name: blazing-fast-dotnet
description: "Make a measured .NET 10/11 workload faster when the cost is in the
  runtime, GC, threading or configuration: profile with dotnet-counters,
  dotnet-trace or perf, read JIT disassembly, and tune GC, ThreadPool, lock
  contention, ASP.NET Core and NativeAOT settings. Not for scanning code for
  anti-patterns (analyzing-dotnet-performance), BenchmarkDotNet
  (microbenchmarking) or SIMD (vectorization)."
---

# Blazing Fast .NET Performance

> [!WARNING]
> Much of the advice here might not age well: as .NET evolves, old hacks and custom knobs may become obsolete or even detrimental. Apply only after careful consideration and testing. Revisit periodically to ensure continued relevance.

This skill focuses on optimizing .NET applications for maximum performance, providing tips, techniques, and best practices to achieve blazing-fast execution times. It targets .NET 10.0 and 11.0. Older versions have not been tested.

**Contents**

- [Profiling and Performance Analysis](#profiling-and-performance-analysis)
  - [dotnet-counters](#dotnet-counters)
  - [dotnet-trace](#dotnet-trace)
  - [Low-level profiling with Linux `perf`](#low-level-profiling-with-linux-perf)
  - [Popular low-level problems](#popular-low-level-problems)
  - [Inspecting JIT codegen](#inspecting-jit-codegen)
- [Best practices for high-performance C# code](#best-practices-for-high-performance-c-code)
  - [Quick tips](#quick-tips)
  - [Strings and globalization](#strings-and-globalization)
  - [Thread pool starvation](SKILL-CONTINUATION.md#thread-pool-starvation)
  - [Async and runtime-async](SKILL-CONTINUATION.md#async-and-runtime-async)
  - [Contention on shared state](SKILL-CONTINUATION.md#contention-on-shared-state)
    - [False sharing](SKILL-CONTINUATION.md#false-sharing)
  - [Helping the JIT optimize](SKILL-CONTINUATION.md#helping-the-jit-optimize)
  - [Safe vectorization (SIMD or SWAR)](SKILL-CONTINUATION.md#safe-vectorization-simd-or-swar)
    - [Span.Slice and range syntax](SKILL-CONTINUATION.md#spanslice-and-range-syntax)
  - [Generic specialization via static abstract members](SKILL-CONTINUATION.md#generic-specialization-via-static-abstract-members)
- [ASP.NET Core](SKILL-CONTINUATION.md#aspnet-core)
  - [Hosting and logging](SKILL-CONTINUATION.md#hosting-and-logging)
  - [JSON and response writing](SKILL-CONTINUATION.md#json-and-response-writing)
  - [Routing and middleware](SKILL-CONTINUATION.md#routing-and-middleware)
  - [Kestrel socket transport](SKILL-CONTINUATION.md#kestrel-socket-transport)
  - [Beyond benchmarks](SKILL-CONTINUATION.md#beyond-benchmarks)
- [Magic knobs to Tune .NET Performance](SKILL-CONTINUATION.md#magic-knobs-to-tune-net-performance)
- [NativeAOT-specific tuning](SKILL-CONTINUATION.md#nativeaot-specific-tuning)
- [General notes](SKILL-CONTINUATION.md#general-notes)

# Profiling and Performance Analysis

Start cheap and go deeper only when needed: counters (what kind of bottleneck?) → traces (where?) → `perf` and JIT disassembly.
Install the tools with:

```sh
dotnet tool install -g dotnet-counters
dotnet tool install -g dotnet-trace
dotnet tool install -g dotnet-stack
dotnet tool install -g dotnet-symbol
```

## dotnet-counters

[dotnet-counters](https://learn.microsoft.com/dotnet/core/diagnostics/dotnet-counters) is a low-overhead, first-level triage tool. Run it while the app is under load:

```sh
dotnet-counters monitor -p <pid>                                    # System.Runtime counters by default
dotnet-counters monitor -p <pid> --counters System.Runtime,Microsoft.AspNetCore.Hosting,System.Net.Http
dotnet-counters collect -p <pid> --format csv -o counters.csv      # save for post-processing
```

See the `System.Runtime` [built-in metrics](https://learn.microsoft.com/dotnet/core/diagnostics/built-in-metrics-runtime) (.NET 9+) for what each counter means. Typical readings:

| Symptom | Counters | Next step |
| --- | --- | --- |
| Low CPU, rising latency | `dotnet.thread_pool.queue.length` grows, `dotnet.thread_pool.thread.count` keeps creeping up | [Thread pool starvation](SKILL-CONTINUATION.md#thread-pool-starvation) |
| Throughput doesn't scale with cores | `dotnet.monitor.lock_contentions` rate | `dotnet-trace --clrevents contention`, [Contention on shared state](SKILL-CONTINUATION.md#contention-on-shared-state) |
| High CPU, much of it in GC | `dotnet.gc.pause.time`, `dotnet.gc.collections` (gen2 share), `dotnet.gc.heap.total_allocated` rate | `gc-verbose` under [dotnet-trace](#dotnet-trace), then the GC rows in [Magic knobs](SKILL-CONTINUATION.md#magic-knobs-to-tune-net-performance) |
| Unexplained slow requests | `dotnet.exceptions` rate | `dotnet-trace --clrevents exception` |
| Numbers still drifting | `dotnet.jit.compiled_methods` still growing | Not at steady state yet: warm up longer |

## dotnet-trace

[dotnet-trace](https://learn.microsoft.com/dotnet/core/diagnostics/dotnet-trace) collects EventPipe traces on any OS without root or a native profiler (managed frames only):

```sh
dotnet-trace collect -p <pid> --duration 00:00:00:10    # default profiles: dotnet-common + dotnet-sampled-thread-time
dotnet-trace collect -p <pid> --profile gc-verbose      # GCs + sampled allocations: which types/stacks allocate
dotnet-trace collect -p <pid> --clrevents contention    # lock contention events with stacks
dotnet-trace collect -p <pid> --providers Microsoft-Windows-DotNETRuntime:0x80000000000:4  # .NET 10+: randomized allocation sampling, cheaper than gc-verbose
dotnet-trace collect -- ./MyApp arg1                    # trace from startup
dotnet-trace list-profiles

dotnet-trace report trace.nettrace topN -n 20           # top methods (exclusive) as plain text
dotnet-trace report trace.nettrace topN -n 20 --inclusive
dotnet-trace convert trace.nettrace --format Speedscope # open in https://www.speedscope.app
```

On Linux with kernel 6.4+ and root, `dotnet-trace collect-linux` (.NET 10+) records native, kernel and managed frames in one trace without the `perf` setup below.

For more tips on using `dotnet-trace`, refer to the [dotnet-trace collection skill](https://raw.githubusercontent.com/dotnet/skills/refs/heads/main/plugins/dotnet-diag/skills/dotnet-trace-collect/SKILL.md).

## Low-level profiling with Linux `perf`

The instructions below are mostly for CoreCLR/JIT scenarios on Linux with the native `perf` tool. NativeAOT/R2R scenarios should presumably work as is, without `perf inject`.

Typically, the following environment variables need to be set in the context of the running application:

```sh
DOTNET_PerfMapEnabled=1
DOTNET_PerfMapStubGranularity=3
DOTNET_JitFramed=1
DOTNET_EnableWriteXorExecute=0
```

`DOTNET_PerfMapEnabled` has an overhead of its own: set it for the profiling run only, not for the runs you take throughput numbers from.

What to profile depends on the scenario. Typically it's steady-state performance, so wait until the process is properly warmed up (e.g. 1 minute), then attach and collect traces:

```sh
perf record -k 1 -g -F 3999 -p $PROCESS_PID -o perf.data -- sleep 5
```
Next, symbolize the collected JIT frames using `perf inject`:

```sh
perf inject --input perf.data --jit --output perfjit.data
```

Then use the resulting `perfjit.data` file as needed, e.g. to generate flame graphs or annotated asm:

```sh
# annotated asm & report:
perf report --input perfjit.data --no-children --percent-limit 1 --stdio > perf_report.txt
perf annotate --stdio2 -i perfjit.data --percent-limit 1 -M intel > perf.asm

# Generate flamegraph (svg)
git clone --depth 1 --quiet https://github.com/brendangregg/FlameGraph || true
perf script -i perfjit.data | ./FlameGraph/stackcollapse-perf.pl | ./FlameGraph/flamegraph.pl > flamegraph.svg
```

Now `perf.asm` contains the annotated assembly output for the hottest methods in your application. Keep in mind that sample attribution is imprecise ("skid"): the cost is often reported on an instruction shortly after the one that actually stalls (e.g. right after a slow load or division), so inspect the neighboring instructions too.

In case of missing symbols you may need to use `dotnet-symbol` to download the necessary debug symbols for .dll/.dylib/.so:

```sh
dotnet-symbol --symbols $PUBLISH_FOLDER/*.dll
dotnet-symbol --symbols $PUBLISH_FOLDER/*.so
```

All other `perf`-related techniques (e.g. c2c, branch profiling, cache misses) can be applied similarly, depending on the performance aspects you want to analyze.

For simple functions, create a self-contained console application that calls the function in an infinite loop. For BenchmarkDotNet, use the in-process toolchain (`-i` or `[InProcess]`) with a long iteration duration and a very large iteration count so it is clear which process to attach `perf` to.

## Popular low-level problems

- Cache contention and false sharing in multi-threaded code. Fix with per-thread data and padding (see [False sharing](SKILL-CONTINUATION.md#false-sharing)).
- Bounds checks not being elided by the JIT.
- Redundant computations that the JIT doesn't hoist out of loops or remove through common subexpression elimination (CSE).
- Store-to-load forwarding stalls, e.g. writing a struct field by field and reading it back with a wider load.
- Huge methods (giant `switch`, generated code, heavy inlining) running out of JIT-tracked locals (1024 by default, including JIT temps). Locals over the limit are untracked: they stay on the stack and miss most optimizations. Near the limit, the JIT also stops inlining (`too many locals` in inlining-failure events). Disasm shows lots of stack spills. Split the method, or try `DOTNET_JitMaxLocalsToTrack=0x10000` (see the knobs table).
- Register spills across calls in hot loops: even a rarely taken `[NoInlining]` call inside a loop caps live loop variables to x64's callee-saved registers (5 on Unix, 7 on Windows), spilling the rest to the stack every iteration.
- Bad data locality causing cache misses.
- Code alignment noise. Loop or branch placement, Intel JCC erratum - not something we can control, just to keep in mind when analyzing performance variations.
- GC's alignment is 8 bytes (64-bit), which might not be suitable for SIMD optimizations (e.g. AVX512 might penalize every load/store if misaligned since the cache line is 64 bytes).

## Inspecting JIT codegen

These are diagnostic switches (not tuning knobs) and work with the shipped Release runtime:

```sh
DOTNET_JitDisasm="Test"            # method list: 'Test', 'Program:Test', '*Test*', 'Program:*' (space-separated)
DOTNET_JitDisasmSummary=1          # list every jitted method with its tier
DOTNET_JitStdOutFile=/tmp/jit.txt  # write JIT output to a file instead of stdout
DOTNET_JitDisasmDiffable=1         # stable output (no addresses) for before/after diffs
DOTNET_JitDisasmOnlyOptimized=1    # show only Tier-1/FullOpts code
```
^ might require `MethodImplOptions.NoInlining` on the method to ensure it gets JIT-compiled and not inlined away.

> [!TIP]
> Set them only for the app process, not for `dotnet run`, which would also dump the SDK's own methods.

- A method is compiled several times as it tiers up. Judge the last version: header `; Tier1 code` (or `; Tier1-OSR code` / `; FullOpts code`), ideally with `; optimized using Dynamic PGO`. `; Tier0 code` and `; Instrumented Tier0 code` are unoptimized. Methods with `stackalloc` stay at `Tier0-FullOpts` (`Synthesized PGO`), hitting a long loop on call #1 triggers `Tier1-OSR` before Dynamic PGO data is collected (warm up with 30+ short calls first), and newly JITted methods reset the 100 ms tiering timer.
- BCL methods precompiled with ReadyToRun show up only once they get hot and are re-jitted at Tier1.
- NativeAOT: pass the same options to ILC, e.g. `<IlcArg Include="--codegenopt:JitDisasm=Test" />` and `<IlcArg Include="--codegenopt:JitStdOutFile=jit.txt" />`.
- Inlining decisions: `DOTNET_JitPrintInlinedMethods` needs a Checked JIT. On the Release runtime, collect the `MethodJitInliningSucceeded`/`MethodJitInliningFailed` events (with the reason) via `dotnet-trace collect --providers Microsoft-Windows-DotNETRuntime:0x1000:5`.

# Best practices for high-performance C# code

> [!IMPORTANT]
> Only safe C# code is considered in these best practices. Unsafe code is highly discouraged and not covered here.

Apply these tips only to code that the task covers and that a measurement shows to be hot, one change at a time.

## Quick tips

- Use [source-generated System.Text.Json](https://learn.microsoft.com/dotnet/standard/serialization/system-text-json/source-generation): pass generated `JsonTypeInfo<T>` to avoid reflection-based metadata discovery and enable supported serialization fast paths. Preserve existing serialization options and behavior.
- Use [`[LoggerMessage]`](https://learn.microsoft.com/dotnet/core/extensions/logging/source-generation) source-generated logging to avoid template parsing, boxing, and temporary allocations. Still guard expensive argument computation with `IsEnabled`.
- Use [`[GeneratedRegex]`](https://learn.microsoft.com/dotnet/standard/base-types/regular-expression-source-generators) for compile-time-known patterns instead of runtime pattern compilation. Preserve options, culture, and match timeouts.
- Prefer optimized bulk APIs over handwritten loops: `Span.CopyTo`, `Clear`, `Fill`, `SequenceEqual`, and `IndexOf` already have specialized implementations, including SIMD where appropriate.
- Use RVA-backed spans `static ReadOnlySpan<long> RVA => [1, 2, 3];` for immutable data (only primitives, e.g., `long`, `byte`, `char`) - the data will be embedded into metadata, the JIT can constant-fold it without static-base checks, and indexing a 256-entry RVA span by `byte` eliminates the bounds check too.
- Prefer static lambdas and state-passing overloads in hot paths to avoid capturing closures.
- Parse and format UTF-8 directly: numeric `TryParse(ReadOnlySpan<byte>, ...)` and `TryFormat(Span<byte>, ...)` avoid intermediate strings and UTF-8/UTF-16 transcoding. Preserve culture and formatting semantics.
- Cache `SearchValues<char>` / `SearchValues<byte>` for repeated searches against fixed sets; use `SearchValues<string>` for multi-substring searches. Construction has a cost, so do not create these per call.
- Consider `FrozenDictionary` / `FrozenSet` for build-once, read-many data. Their construction cost must be amortized over enough lookups; preserve the intended comparer.
- Use dictionary alternate lookups from spans: `dictionary.GetAlternateLookup<ReadOnlySpan<char>>()` avoids allocating temporary string keys when the comparer supports it. Use `TryGetAlternateLookup` when comparer support is not known.
- Implement `IEquatable<T>` and a good `GetHashCode` for struct dictionary/set keys. This can avoid expensive default equality paths, boxing, and collision-heavy hashes.
- Try [`TensorPrimitives`](https://learn.microsoft.com/dotnet/api/system.numerics.tensors.tensorprimitives) before hand-vectorizing numeric operations. Its span-based implementations handle SIMD and tails; prefer it over manual SIMD loops or LINQ for things like finding min/max, sums, etc.
- Prefer [`[LibraryImport]`](https://learn.microsoft.com/dotnet/standard/native-interop/pinvoke-source-generation) over `[DllImport]` for supported signatures to generate marshalling at build time; both `DllImport` and `LibraryImport` require `AllowUnsafeBlocks=true` under unsafe-v2, but if interop is not avoidable, `LibraryImport` is generally preferred.
- Use `static readonly` flags for genuinely immutable process-wide configuration. Optimized JIT code can fold their values and eliminate disabled branches.
- Cache fields in locals in synchronous hot loops (`var items = _items;`). The JIT often can't do it for you: calls and stores through references may modify the field, and the memory model restricts hoisting reads. Locals also enable bounds check elimination for arrays/spans. **Exception:** do *not* copy fields into locals that stay live across an `await`, as `this` is already captured and extra live locals bloat the async state machine or runtime-async continuation.
- Consider `Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping` for UTF-8 JSON-only responses ([documentation](https://learn.microsoft.com/dotnet/standard/serialization/system-text-json/character-encoding#serialize-all-characters)). Never embed its raw output in HTML or `<script>`; any custom encoder disables STJ's generated serialization fast path, so benchmark rather than assuming the gains add up.
- Create `JsonSerializerOptions` once and reuse it (CA1869). A new instance with the same settings still pays a global cache lookup; one that also creates converter instances (`Converters = { new JsonStringEnumConverter() }`) misses that cache, since converters compare by reference, and rebuilds metadata for every type it touches on each call.
- For most bit/byte and hex manipulations, prefer `BitOperations`, `BinaryPrimitives`, `BitConverter`, SIMD-vectorized `Convert.FromHexString` / `Convert.ToHexStringLower` (up to ~9x faster than scalar hex loops on non-repeating inputs), or static numeric helpers such as `uint.Log2`, `uint.Log10` (.NET 11+, exact and division-free; the digit count is `uint.Log10(x) + 1`), `uint.PopCount`, and `uint.TrailingZeroCount`.
- Span/ReadOnlySpan have many optimized extension methods via `MemoryExtensions` (`SequenceEqual`, `IndexOf`, `IndexOfAnyExcept`, `IndexOfAnyWhiteSpace` / `IndexOfAnyExceptWhiteSpace` in .NET 11+, `LastIndexOf`, `StartsWith`, `CommonPrefixLength`) - prefer these over manual loops. Prefer `span.Contains(x)` over `span.IndexOf(x) >= 0` when the index is not needed, as it skips trailing-zero lane extraction after a SIMD match.
- Don't pin benchmarks to a single core - doing so might significantly affect internal VM heuristics (e.g. tiered compilation timing).
- For BenchmarkDotNet methodology, see the [dotnet/runtime microbenchmark skill](https://github.com/dotnet/runtime/blob/main/.github/skills/microbenchmark/SKILL.md).
- `AggressiveOptimization` is usually a deoptimization.
- Overusing `AggressiveInlining` may hurt performance (e.g. by exhausting the inliner's time budget or increasing the number of tracked local variables).
- Moving rarely taken paths (grow/resize, slow fallback) into a separate method marked with `[MethodImpl(MethodImplOptions.NoInlining)]` may improve performance (as `List<T>.Add` does with `AddWithResize`), but it may also hinder escape analysis. Avoid passing hot loop locals by `ref` into that helper (including `Array.Resize(ref arr, ...)`): doing so address-takes them for the whole method, causing stack spills and breaking BCE; return updated `(arr, cursor)` by value instead.
- Don't put too much data into TLS (Thread-Local Storage) - excessive use can lead to increased memory usage and cache pressure, reducing overall performance (there can be a lot of threads, each with its own copy).
- Consider `CollectionsMarshal.AsSpan(list)` for `List<T>` (there is no `List<T>.AsSpan()`), or `.AsSpan()` on collections that support it, to avoid unnecessary overhead from bound and covariance checks, and to enable span-based algorithms directly on the collection's underlying memory. Don't add or remove list items while the span is in use.
- Avoid multidimensional arrays (`T[,]`, `T[,,]`): they are poorly optimized by the JIT (e.g. no bounds check elimination). Prefer a flat `T[]` (`data[row * width + col]`) or jagged `T[][]`.
- Prefer XXH3 via Microsoft's `System.IO.Hashing.XxHash3` for fast fingerprinting of large blobs. Use `XxHash128` when 128-bit fingerprints are needed. For exact deduplication, verify matches byte for byte. Use cryptographic hashes when security requires them. NOTE: Be careful with data that may contain garbage or uninitialized bytes (e.g. arrays of structs with padding).
- Split without allocating: `foreach (Range r in span.Split(','))` (.NET 9+) or `span.Split(destinationRanges, ',')`, instead of `string.Split` plus `Substring`.
- Use `System.Threading.Lock` (.NET 9+) rather than `object` for new `lock` targets.
- For tiny loop bodies, `Parallel.For` pays a delegate call per element. Iterate ranges instead: `Parallel.ForEach(Partitioner.Create(0, n), range => { for (int i = range.Item1; i < range.Item2; i++) ... })`.
- `Console.Out` flushes after every write. For heavy output, write through one buffered `Stream`/`StreamWriter` over `Console.OpenStandardOutput()` and flush once at the end. Before .NET 12, `StreamWriter.Write(int/long/double)` allocated a `string` per call, so format into a stack span via `TryFormat` + `writer.Write(span[..written])` (or use `Utf8.TryWrite` into a buffered UTF-8 stream).
- To read a large file from several threads, use `File.OpenHandle` + `RandomAccess.Read(handle, buffer, fileOffset)`: offset-based, thread-safe, no shared position and no `FileStream` buffering layer.
- When an API requires a `Stream` (.NET 11+), wrap in-memory data with `ReadOnlyMemoryStream`, `WritableMemoryStream`, `ReadOnlySequenceStream`, or `StringStream(text, Encoding.UTF8)` (encodes on the fly into the caller's read buffer) instead of copying with `.ToArray()` or `Encoding.UTF8.GetBytes`.
- For in-memory compression (.NET 11+), prefer `ZstandardEncoder`/`ZstandardDecoder` (often 2-15x faster than Brotli/Deflate at comparable ratios) or span-based `GZipEncoder`/`ZLibEncoder`/`DeflateEncoder` over stream wrappers, **but avoid their static `TryCompress`/`TryDecompress` methods in hot loops**: each static call allocates and destroys a full native compression context (`ZSTD_CCtx` / `z_stream`). Reuse an instance per thread and call `.Reset()`.
- On `HttpClient` (`HttpHeaders`), accessing typed collection properties like `request.Headers.AcceptEncoding` or `response.Content.Headers.ContentEncoding` eagerly allocates wrapper collections even just to check `.Count`. Read via `headers.NonValidated.TryGetValues(...)` and write known-valid headers with `TryAddWithoutValidation`.

## Strings and globalization

- Prefer ordinal operations. Culture-sensitive comparisons go through ICU, are many times slower than ordinal ones, and are often a correctness bug anyway.
- Culture-sensitive by default: `string.Compare`, `CompareTo`, `StartsWith(string)`, `EndsWith(string)`, `IndexOf(string)`, `LastIndexOf(string)`, `ToUpper()`, `ToLower()`, and default string sorting (`Array.Sort`, `List<T>.Sort`, `OrderBy`, `SortedDictionary`/`SortedSet` with the default comparer). Pass `StringComparison.Ordinal`/`OrdinalIgnoreCase` or `StringComparer.Ordinal`; analyzers CA1307, CA1309 and CA1310 find these calls.
- Already ordinal: `==`, `Equals`, `Contains(string)`, `Replace(string, string)`, `IndexOf(char)`, `Split`, `GetHashCode`, and the default `Dictionary`/`HashSet` comparer.
- Case-insensitive equality: `string.Equals(a, b, StringComparison.OrdinalIgnoreCase)` instead of `a.ToLower() == b.ToLower()` (two allocations plus culture rules). When normalized casing is needed (.NET 11+), `str.ToUpperOrdinal()` / `ToLowerOrdinal()` (and span overloads) match `OrdinalIgnoreCase` 1:1 and return the original `string` without allocating when an ASCII string is already in the target case. For pure ASCII data, `System.Text.Ascii` has vectorized `EqualsIgnoreCase`, `ToUpper`/`ToLower` (span to span) and `IsValid`.
- `Dictionary<string, T>` / `HashSet<string>` use fast non-randomized hashing only with the default comparer, `StringComparer.Ordinal` or `StringComparer.OrdinalIgnoreCase` (falling back to randomized hashing only on heavy collisions). Any other comparer loses it.
- Stay in UTF-8 when input and output are UTF-8: search, parse and format `ReadOnlySpan<byte>` directly (`u8` literals, `SearchValues<byte>`, `TryParse`/`TryFormat` on bytes, `Utf8.TryWrite`) and convert to `string` only when needed.
- If the app needs no culture data, `<InvariantGlobalization>true</InvariantGlobalization>` removes the ICU dependency (faster startup, less memory) and makes culture-sensitive string operations ordinal. This changes behavior, so verify the output.

Read [the remaining instructions](SKILL-CONTINUATION.md) to continue.
