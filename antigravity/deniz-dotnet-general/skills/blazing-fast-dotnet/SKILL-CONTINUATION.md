## Thread pool starvation

Symptoms: low CPU and rising latency while `dotnet.thread_pool.queue.length` grows and `dotnet.thread_pool.thread.count` creeps up (beyond the minimum, the pool adds threads slowly). The cause is pool threads blocked instead of running work: sync-over-async (`.Result`, `.Wait()`, `GetAwaiter().GetResult()`), synchronous I/O, or locks held across slow operations.

```sh
dotnet-stack report -p <pid>   # all managed stacks: many threads parked in the same Wait/GetResult frame is the culprit
dotnet-trace collect -p <pid> --providers Microsoft-Windows-DotNETRuntime:0x40000000000:5  # .NET 9+: wait events with stacks
```

The fix is to make the blocked path async end to end; wrapping it in `Task.Run` only moves the blocked thread. As a stopgap, raise the minimum worker count with `ThreadPool.SetMinThreads` or `DOTNET_ThreadPool_ForceMinWorkerThreads` (see the knobs table).

## Async and runtime-async

- Under .NET 11+ runtime-async (`<Features>runtime-async=on</Features>`), non-`async` wrapper methods that directly return `InnerAsync(...)`, `Task.FromResult(x)`, `Task.CompletedTask`, or `ValueTask` compile to zero-allocation fast paths when awaited by a runtime-async caller. **Cliff:** storing that `Task` into a local or field first (`Task t = InnerAsync(); _pending = t; return t;`) forces materializing a real heap `Task` object. If nothing awaits or inspects the stored `Task`, track in-progress state with a `bool` plus `try/finally` instead.
- Runtime-async currently ignores `[AsyncMethodBuilder(typeof(PoolingAsyncValueTaskMethodBuilder<>))]`, silently losing state-machine pooling unless the method opts out via `[RuntimeAsyncMethodGeneration(false)]` (declared as `internal sealed class RuntimeAsyncMethodGenerationAttribute(bool runtimeAsync) : Attribute` in `System.Runtime.CompilerServices`). Benchmark before assuming runtime-async reduces allocations on pooled `ValueTask` hot paths.
- Keep fewer than 16 distinct `AsyncLocal<T>` values per execution flow on .NET 10/11: at 17+ entries, `ExecutionContext` switches to a dictionary cloned on every write (~4-5x jump). Group related context fields into a single immutable object stored in one `AsyncLocal`.
- Long-lived background registrations (`new Timer(...)`, `ThreadPool.RegisterWaitForSingleObject`) capture the caller's `ExecutionContext` and pin request `AsyncLocal` graphs for the lifetime of the timer/wait. Use `ThreadPool.UnsafeQueueUserWorkItem`, `ThreadPool.UnsafeRegisterWaitForSingleObject`, or `ExecutionContext.SuppressFlow()` for shared infrastructure.
- In `IValueTaskSource.OnCompleted` and pipelined producer-to-consumer handoffs, queue continuations with the generic `ThreadPool.UnsafeQueueUserWorkItem(continuation, state, preferLocal: true)` overload: async machinery recognizes its own callback object to skip allocating a work item, and `preferLocal: true` keeps pipelined data warm in the current core's L1/L2 cache.

## Contention on shared state

Writes to one shared location from many threads (`Interlocked.Increment` on a global counter, a shared "total" field, etc.) serialize all of them on a single cache line, so throughput can get *worse* as cores are added. Split the state, update only the local part, and combine on read. Two options:

**1. Per-core stripes** - index an array by `Thread.GetCurrentProcessorId()` (cheap: cached and periodically refreshed). The id is only a hint: threads migrate, and ids can exceed `ProcessorCount` (hence the modulo), so keep `Interlocked` on the stripe - it's almost always uncontended. Fixed memory and allocation-free reads; works with any number of threads (thread pool, request handlers). Stripes must be padded, see [False sharing](#false-sharing).

```cs
sealed class StripedCounter
{
    private readonly PaddedLong[] _stripes = new PaddedLong[Environment.ProcessorCount];

    public void Increment()
    {
        PaddedLong[] stripes = _stripes;
        Interlocked.Increment(ref stripes[(uint)Thread.GetCurrentProcessorId() % (uint)stripes.Length].Value);
    }

    // Not an atomic snapshot, which is fine for statistics.
    public long Sum()
    {
        PaddedLong[] stripes = _stripes;
        long sum = 0;
        for (int i = 0; i < stripes.Length; i++)
            sum += Volatile.Read(ref stripes[i].Value);
        return sum;
    }
}
```

**2. `ThreadLocal<T>` with `trackAllValues: true`** - each thread updates its own slot with no atomics at all; sum `Values` on read. `Values` allocates a list and includes values of threads that have already exited, and every thread that ever touched it keeps a slot, so this suits a bounded set of long-lived threads (e.g. `Parallel` workers) where writes vastly outnumber reads. Dispose the `ThreadLocal<T>` when done.

```cs
private readonly ThreadLocal<long> _count = new(trackAllValues: true);

void OnItem() => _count.Value++;
long Total() => _count.Values.Sum();
```

If the work structure allows it, aggregating into plain locals and combining once per task/partition (`Parallel.For` with `localInit`/`localFinally`) is cheaper than both.

### False sharing

Threads writing *different* variables still contend if those variables share a cache line (64 bytes on most x64/arm64 CPUs, 128 bytes on Apple M-series): every write invalidates the line in the other cores' caches. The naive striped counter is the classic case:

```cs
// 8 longs per 64-byte line: the per-core slots look independent, but cores keep stealing the line from each other.
long[] stripes = new long[Environment.ProcessorCount];
Interlocked.Increment(ref stripes[(uint)Thread.GetCurrentProcessorId() % (uint)stripes.Length]);
```

Fix it by padding each slot so no two hot values can land on the same line:

```cs
struct PaddedLong
{
    public long Value;
#pragma warning disable CS0169 // padding only
    private InlineArray8<long> _padding; // 64 bytes: adjacent Values are 72 bytes apart
#pragma warning restore CS0169
}
```

- Most server hardware (all x64 CPUs and Neoverse-based arm64 CPUs such as Cobalt and Graviton) has 64-byte cache lines, so 64 bytes of padding is usually sufficient. Apple M-series CPUs have 128-byte cache lines, so consider padding to 128 bytes there.
- **Padding a field inside a `class` requires a nested `struct`**: the CLR uses `LayoutKind.Auto` on managed classes (`[StructLayout]` on a `class` only affects native marshaling) and freely reorders class fields, so putting a plain padding field between two class fields does *not* prevent false sharing. Wrap the hot value in a sequential/explicit `struct` with padding both before and after `Value` (`InlineArray8<long> _before; public long Value; InlineArray8<long> _after;`).
- Do not store hot atomic counters in a small `long[]`: indexing `counters[i]` loads `counters.Length` from the array header on the same cache line, and plain loads mixed with atomic RMWs defeat ARM64 LSE "far atomics" and force cache-line ping-pong. Use named fields in a padded struct instead.
- Never gate a hot `ConcurrentDictionary.TryGetValue` with `.Count > 0` or `.IsEmpty`: `.Count` unconditionally acquires **every bucket lock**, and `.IsEmpty` also acquires every bucket lock whenever the dictionary is actually empty (~40x slower than non-empty). Call `TryGetValue` directly, or maintain a separate counter if needed.
- Drop `volatile` on write-once lazy-initialized reference fields (`_cached ??= Create()`): object publication already has release semantics for initialized fields, whereas `volatile` adds acquire barriers on every read (costly on ARM64) and blocks JIT hoisting/CSE. When lock-free code only needs load-load or store-store ordering, prefer .NET 10+ `Volatile.ReadBarrier()` / `Volatile.WriteBarrier()` over `Interlocked.MemoryBarrier()` (zero fence instructions on x64 TSO, lightweight one-way `dmb ishld`/`ishst` on ARM64).

## Helping the JIT optimize

The JIT optimizes many patterns automatically, but it sometimes lacks the information it needs to prove an optimization is safe.

If only the final value matters, accumulate it in a local and assign the `out` parameter once before returning. The caller might pass a stack local, but the JIT can't always prove that writes through the `out` parameter won't affect other memory accesses.

```cs
bool TryDoSomething(out int written)
{
    int count = 0;
    // ...
    count += 10;
    // ...
    count += 5;
    written = count;
    return true;
}
```

The same idea applies to fields, `ref` parameters, and **instance fields of mutable `struct` / `ref struct` types** (where `this` is a hidden `byref`, so incrementing `this._pos++` per byte forces memory loads and stores every iteration, especially on ARM64). Copy them into locals, run the loop in registers, and write back once on exit:

```cs
for (int i = 0; i < _arrayField.Length; i++)
{
    _arrayField[i] = 42;
}

// Read the field once:

var array = _arrayField;
for (int i = 0; i < array.Length; i++)
{
    array[i] = 42;
}
```

Accessing the highest index first can let the JIT eliminate bounds checks for lower constant indices into the same array. Only reorder the accesses if the order doesn't matter, including when an index is out of bounds:

```cs
array[10] = 42;
array[9] = 42;
```

The JIT may leave adjacent stores separate to preserve the atomicity guarantees of the original writes:

```cs
void Test(Span<int> a)
{
    if (a.Length == 2)
    {
        a[0] = 1;
        a[1] = 2;
    }
}
```

Here, a `Span<int>` doesn't guarantee 8-byte alignment, so merging the two `int` stores could produce an unaligned write. If you don't need the original atomicity guarantees, you can express a wider write explicitly. Use `MemoryMarshal.AsBytes` to get a byte span, then choose a safe API such as `BinaryPrimitives.WriteInt64LittleEndian` or `BitConverter.TryWriteBytes` based on the byte order you need.

## Safe vectorization (SIMD or SWAR)

In .NET 11.0 the JIT got improvements in bounds check elimination and now recognizes the following shape for safely loading and processing multiple elements from an array/span:

```cs
while (data.Length >= CNS)
{
    // JIT knows that the slice has at least CNS elements, so bounds checks can be elided.
    // e.g.:
    //  VectorX.Create(data);
    //  BitConverter.ToInt32(data);
    //  BinaryPrimitives.ReadInt32LittleEndian(data);
    //  etc.
    data = data.Slice(CNS);
}
```

For example, the following C# snippet has no bounds checks in .NET 11.0:

```cs
int Sum(Span<int> data)
{
    Vector128<int> sum = default;
    while (data.Length >= Vector128<int>.Count)
    {
        sum += Vector128.Create(data);
        data = data.Slice(Vector128<int>.Count);
    }
    int result = Vector128.Sum(sum);
    foreach (var t in data)
        result += t;
    return result;
}
```

.NET 12.0 (Preview 1 or main) extends it to more complex loop shapes (e.g. multiple spans):

```cs
static bool Equal(ReadOnlySpan<ushort> a, ReadOnlySpan<ushort> b)
{
    if (a.Length != b.Length)
        return false;

    int i = 0;
    if (Vector128.IsHardwareAccelerated)
    {
        for (; i <= a.Length - Vector128<ushort>.Count; i += Vector128<ushort>.Count)
        {
            var va = Vector128.Create(a.Slice(i));
            var vb = Vector128.Create(b.Slice(i));
            if (va != vb)
                return false;
        }
    }

    for (; i < a.Length; i++)
    {
        if (a[i] != b[i])
            return false;
    }

    return true;
}
```
^ has no bounds checks for the main loop in .NET 12.0 (Preview 1).

> [!TIP]
> This only illustrates the loop shape. For this exact task, just call `a.SequenceEqual(b)`.

More info about vectorization and SIMD in .NET can be found in the [official documentation](https://learn.microsoft.com/en-us/dotnet/standard/simd). Also consider using [TensorPrimitives](https://learn.microsoft.com/dotnet/api/system.numerics.tensors.tensorprimitives). The [dotnet/runtime vectorization skill](https://github.com/dotnet/runtime/blob/main/.github/skills/vectorization/SKILL.md) has authoring and testing checklists (remainder handling, running with `DOTNET_EnableAVX2=0` / `DOTNET_EnableHWIntrinsic=0` to cover every path); the `unsafe` load/store variants it mentions are out of scope here.

Additional safe SIMD tips (.NET 11+):

- **Unrolled constant-offset slices and overlapping tail loads**: inside `while (data.Length >= K * 4)`, fixed-offset loads from `data`, `data.Slice(K)`, `data.Slice(K * 2)`, and `data.Slice(K * 3)` before `data = data.Slice(K * 4)` are all bounds-check-free. For idempotent reductions (`Min`, `Max`, bitwise `|`/`&`, validation) when `orig.Length >= K`, loop `while (data.Length > K)` and finish with one overlapping `Vector256.Create(orig.Slice(orig.Length - K))` instead of a scalar tail loop.
- **Never reduce a vector horizontally with `vec[i]`**: variable lane indexing spills the vector register to the stack and triggers a store-to-load forwarding stall (6-28x slower). When no built-in horizontal helper (like `Vector128.Sum`) exists, halve `Vector512` → `Vector256` → `Vector128` with `GetLower()`/`GetUpper()`, then fold lanes in registers with `Vector128.Shuffle` + `ToScalar()`:

```cs
static short HorizontalMax(Vector128<short> x)
{
    x = Vector128.Max(x, Vector128.Shuffle(x, Vector128.Create((short)4, 5, 6, 7, 0, 1, 2, 3)));
    x = Vector128.Max(x, Vector128.Shuffle(x, Vector128.Create((short)2, 3, 0, 1, 4, 5, 6, 7)));
    x = Vector128.Max(x, Vector128.Shuffle(x, Vector128.Create((short)1, 0, 2, 3, 4, 5, 6, 7)));
    return x.ToScalar();
}
```

- **Cross-platform lane and match intrinsics (.NET 11+)**: prefer `Vector128/256/512` `ZipLower`/`ZipUpper`, `UnzipEven`/`UnzipOdd`, and `Reverse` over generic table `Shuffle` (they lower to fixed single-instruction unpacks/shuffles). On ARM64, there is no `movemask` instruction, so prefer `Vector128.IndexOf` / `IndexOfWhereAllBitsSet` / `Count` over `ExtractMostSignificantBits()` + `TrailingZeroCount` unless iterating multiple set bits.
- **128-entry byte LUTs on AVX-512 VBMI**: `Avx512Vbmi.PermuteVar64x8x2(lo64, indices, hi64)` (`vpermt2b`) classifies 64 ASCII bytes against two 64-byte RVA tables in one safe instruction (useful for lexers, tokenizers, and UTF-8/JSON scanners).

### Span.Slice and range syntax

Before .NET 11.0, prefer `span.Slice(start)` to range syntax (`span[start..]`) for performance.

On .NET 10.0 and 11.0, when the JIT leaves redundant safety checks on a computed slice, try expressing the slice in simpler steps (no longer needed in .NET 12.0, which folds `span.Slice(4, span.Length - 8)` directly):

```cs
Span<int> Test(Span<int> span)
{
    if (span.Length >= 8)
    {
        span = span.Slice(4, span.Length - 8); // Redundant safety check remains.
    }
    return span;
}

Span<int> Test_opt(Span<int> span)
{
    if (span.Length >= 8)
    {
        span = span.Slice(4);
        span = span.Slice(0, span.Length - 4); // Redundant safety checks are eliminated.
    }
    return span;
}
```

The extra slicing is less readable, so use this workaround only when it measurably improves a hot path. It is no longer needed in .NET 12.0+.

## Generic specialization via static abstract members

Static abstract interface members let you specialize a generic method for values supplied by struct tags, without duplicating its source code. The JIT generates separate native versions of `Big<C42>` and `Big<C100>`. In optimized code, it can inline the small `Value` getters and fold expressions and branches that use `T.Value`. This works even when `Big<T>` itself is too large to inline; The tradeoff is increased native code size. `T.Value` is not a C# compile-time constant: constant folding depends on JIT optimizations and getter inlining.

```cs
using System.Runtime.CompilerServices;

interface IConstant {
    static abstract int Value { get; }
}

readonly struct C42 : IConstant {
    public static int Value => 42;
}

readonly struct C100 : IConstant {
    public static int Value => 100;
}

static class Example
{
    static int Big<T>(int x) where T : struct, IConstant
    {
        int arg = T.Value;

        // The large body would go here.

        return arg == 42 ? x * arg : x + arg;
    }

    static int Use42(int x) => Big<C42>(x);
    static int Use100(int x) => Big<C100>(x);
}
```

It is also handy for scenarios where you want to leverage different vector sizes or constants in a generic way, allowing the JIT to generate optimized code for each specialization without duplicating the method's source code. Example: summing an array using different vector widths with static abstract members.

```cs
using System;
using System.Runtime.CompilerServices;
using System.Runtime.Intrinsics;

class Program
{
    static void Main()
    {
        int[] values = new int[1003];

        if (Vector128.IsHardwareAccelerated)
            Console.WriteLine(Sum<Vector128<int>, Ops128>(values));
        if (Vector256.IsHardwareAccelerated)
            Console.WriteLine(Sum<Vector256<int>, Ops256>(values));
        if (Vector512.IsHardwareAccelerated) 
            Console.WriteLine(Sum<Vector512<int>, Ops512>(values));
    }

    [MethodImpl(MethodImplOptions.NoInlining)]
    static int Sum<V, TOps>(ReadOnlySpan<int> s)
        where V : struct
        where TOps : struct, IOps<V>
    {
        V acc = default;
        int count = TOps.Count;

        while (s.Length >= count)
        {
            acc = TOps.Add(acc, TOps.Load(s));
            s = s.Slice(count);
        }

        int sum = TOps.Sum(acc);
        foreach (int x in s) sum = unchecked(sum + x);
        return sum;
    }
}


interface IOps<V> where V : struct
{
    static abstract int Count { get; }
    static abstract V Load(ReadOnlySpan<int> s);
    static abstract V Add(V a, V b);
    static abstract int Sum(V v);
}

readonly struct Ops128 : IOps<Vector128<int>>
{
    public static int Count => Vector128<int>.Count;
    public static Vector128<int> Load(ReadOnlySpan<int> s) => Vector128.Create(s);
    public static Vector128<int> Add(Vector128<int> a, Vector128<int> b) => a + b;
    public static int Sum(Vector128<int> v) => Vector128.Sum(v);
}

readonly struct Ops256 : IOps<Vector256<int>>
{
    public static int Count => Vector256<int>.Count;
    public static Vector256<int> Load(ReadOnlySpan<int> s) => Vector256.Create(s);
    public static Vector256<int> Add(Vector256<int> a, Vector256<int> b) => a + b;
    public static int Sum(Vector256<int> v) => Vector256.Sum(v);
}

readonly struct Ops512 : IOps<Vector512<int>>
{
    public static int Count => Vector512<int>.Count;
    public static Vector512<int> Load(ReadOnlySpan<int> s) => Vector512.Create(s);
    public static Vector512<int> Add(Vector512<int> a, Vector512<int> b) => a + b;
    public static int Sum(Vector512<int> v) => Vector512.Sum(v);
}
```

With NativeAOT, this technique can increase binary size because each value-type instantiation can generate its own copy of the method.

# ASP.NET Core

Code-level advice for HTTP throughput benchmarks. To run the TechEmpower apps against a locally built runtime, see the [dotnet/runtime aspnet-benchmark skill](https://github.com/dotnet/runtime/blob/main/.github/skills/aspnet-benchmark/SKILL.md).

## Hosting and logging

- Start from `WebApplication.CreateSlimBuilder(args)` (or `CreateEmptyBuilder` + `builder.WebHost.UseKestrelCore()`) and add only what's needed. Every middleware component (HTTPS redirection, auth, CORS, response compression, static files, developer exception page) costs something per request. The slim builder drops HTTPS configuration, HTTP/3, regex route constraints, IIS integration and hosting startup assemblies, but still reads `appsettings.json` and still adds a console logger.
- Logging: without an `appsettings.json` that raises `Microsoft.AspNetCore` to `Warning`, the default level is `Information` and the host logs every request to the console - a massive bottleneck. Raising the level removes the log writes, but while any provider is registered the host still creates an `Activity` and a logging scope per request; `builder.Logging.ClearProviders()` removes those too.
- Measure in the `Production` environment. `Development` turns on DI `ValidateScopes`/`ValidateOnBuild`, and `dotnet run` picks it up from `launchSettings.json`: run the published output, or `dotnet run -c Release --no-launch-profile`.

## JSON and response writing

- JSON: register source-generated metadata with `builder.Services.ConfigureHttpJsonOptions(o => o.SerializerOptions.TypeInfoResolverChain.Insert(0, AppJsonContext.Default));`. **Critical:** this alone does not enable the generated `SerializeHandler` fast path, and nothing warns about it. It also needs `[JsonSourceGenerationOptions(JsonSerializerDefaults.Web)]` on `AppJsonContext`, so that its naming policy matches ASP.NET Core's `CamelCase` defaults, and `o.SerializerOptions.Encoder = null`, because ASP.NET Core sets `JavaScriptEncoder.UnsafeRelaxedJsonEscaping` there by default. With `null`, the response also escapes `<`, `>`, `&`, `+`, quotes and non-ASCII characters as `\uXXXX`: the same JSON value in different, often more, bytes. Also note that adding *any* converter to `options.Converters` or setting `options.Encoder` (even `JavaScriptEncoder.Default`) disables `SerializeHandler` globally, and putting `[JsonConverter]`, `[JsonNumberHandling]`, `object`, or `[JsonExtensionData]` on even one property disables `SerializeHandler` for that entire DTO.
- Streaming JSON (`WriteAsJsonAsync` / `SerializeAsync` / `Serialize(Stream, ...)`): System.Text.Json skips `SerializeHandler` for the first 10 calls on each `JsonTypeInfo<T>` (a warmup trap in short benchmarks) and **permanently disables `SerializeHandler` for `T`** if even *one* serialized payload ever exceeds `Options.DefaultBufferSize / 2` (8 KiB by default). Raise `DefaultBufferSize` (`> 2 * maxPayloadBytes`) when occasional responses exceed 8 KiB, or serialize synchronously to a reused `Utf8JsonWriter` (`writer.Reset(response.BodyWriter)` + `JsonSerializer.Serialize(writer, dto, typeInfo)`), which uses `SerializeHandler` from call #1 at any payload size.
- Make response DTOs `sealed` (or structs). A minimal API handler returning a sealed `T` gets a direct serialization path chosen once when the endpoint is built; for a non-sealed class the framework calls `GetType()` on every response and falls back to serializing as `object` when the runtime type differs.
- On the hottest endpoints return `T` itself. `TypedResults.Ok(value)` and `Results.Json(value)` do a type-info lookup and a `GetType()` check per call even for sealed types.
- `WriteAsJsonAsync` never sets `Content-Length`, and Kestrel only fills it in for empty bodies, so HTTP/1.1 responses go out chunked. When the exact size is known up front, set `Response.ContentLength` (a mismatch is an error).
- Static payloads: keep a pre-encoded `static readonly byte[]`, set `ContentLength`, write once. `Results.Text(utf8Span, ...)` copies the span into a new array on each call; the result object is immutable, so create it once in a static field. Don't pass `statusCode` to it on hot paths: that resolves `ILoggerFactory` and creates a logger per request.
- Set headers through the typed properties (`response.Headers.ContentType = ...`, analyzer ASP0015): on Kestrel they are direct field writes, while the string indexer goes through a name lookup.

## Routing and middleware

- A handler that is a plain `RequestDelegate` (`app.MapGet("/x", (HttpContext ctx) => ...)` returning `Task`) bypasses parameter binding and the generated request delegate entirely. If such a lambda returns `Task<T>`, the value is silently discarded (analyzer ASP0016).
- Inline middleware: use `app.Use(async (context, next) => { ...; await next(context); })`. The `next()` form (`Func<Task>`) allocates a closure per request.
- Prefer convention-based middleware classes (constructed once) over `IMiddleware`, which is resolved from DI and released on every request.
- `.ShortCircuit()` on an endpoint (or `app.MapShortCircuit(404, "favicon.ico")`) runs it inside the routing middleware and skips the rest of the pipeline. It throws if the endpoint has auth, CORS or antiforgery metadata.
- Avoid `IHttpContextAccessor` in hot services: once registered (ASP.NET Core Identity does it for you), an `AsyncLocal` is set on every request. Pass `HttpContext` explicitly.

## Kestrel socket transport

Configure with `builder.WebHost.UseSockets(o => ...)`:

- `WaitForDataBeforeAllocatingBuffer = false` trades memory per idle connection for throughput.
- `IOQueueCount` sets the number of I/O queues that socket continuations are scheduled on (default is based on the processor count); `0` schedules them directly on the thread pool.

## Beyond benchmarks

- Output caching (`AddOutputCache`, `.CacheOutput()`): the default policy caches only unauthenticated `GET`/`HEAD` 200 responses without `Set-Cookie`.
- Serve static files that exist at build time with `MapStaticAssets` rather than `UseStaticFiles`: precompressed variants and ETags are computed at build time. Files added later, such as uploads, still need `UseStaticFiles`: the published app returns 404 without it, even when a local run serves them.
- Response compression is CPU per request and is off for HTTPS by default; prefer precompressed assets or the reverse proxy.
- `-p:EnableRequestDelegateGenerator=true` moves minimal API handler codegen from startup to build time (startup win; on by default with `PublishAot` or `PublishTrimmed`).

# Magic knobs to Tune .NET Performance

> [!WARNING]
> It is highly recommended to keep the default settings unless you have measured and understood the performance implications of changing them. 

Most of these knobs are relevant only for server workloads or performance-critical scenarios. They're not applicable for general-purpose libraries.

⭐ - known to have a visible impact on performance (typically, in synthetic benchmarks).

> [!NOTE]
> Numeric `DOTNET_*` values are parsed as **hexadecimal** unless a row says otherwise: `DOTNET_GCHeapCount=16` means 22. Most knobs also have a `runtimeconfig.json`/MSBuild form that takes decimal values (`System.GC.HeapCount`, `System.Threading.ThreadPool.MinThreads`, `<ServerGarbageCollector>`, `<TieredPGO>`). All of them are read once at startup.

| Environment variable (CoreCLR Release, .NET 10.0+) | Default | Values to try | Purpose and trade-offs |
| --- | --- | --- | --- |
| ⭐`DOTNET_SYSTEM_NET_SOCKETS_INLINE_COMPLETIONS` | `0` | `1` | Run I/O continuations directly on poller threads instead of dispatching them to workers - beneficial for workloads with many small requests. ⚠️ Blocking or lengthy continuations can stall I/O ⚠️ Kestrel still dispatches application code to the thread pool unless its `SocketTransportOptions.UnsafePreferInlineScheduling` is also set, which then runs request handlers on the I/O threads. |
| ⭐`DOTNET_ThreadPool_UnfairSemaphoreSpinLimit` | `70` in .NET 10.0; `1024` in current .NET 11.0 | `0`, `0x400`, `0xC00` | Trade worker wake latency against CPU spent spinning. `0` might be useful as a mitigation for high CPU usage (especially on arm64) at the cost of throughput. Large values might improve synthetic benchmark performance. |
| ⭐`DOTNET_GCDynamicAdaptationMode` | `1` | `0` | Disable DATAS for server GC. Can improve throughput at the expense of memory (especially on bursty parallel phases following quiet/single-threaded work where DATAS shrinks heaps and gen0 budgets); compare against tuning DATAS (e.g. `DOTNET_GCDGen0GrowthPercent`) or Workstation GC rather than disabling it blindly. |
| ⭐`DOTNET_HillClimbing_Disable` | `0` | `1` | Disable ThreadPool hill climbing (improves time to steady state). |
| `DOTNET_SYSTEM_NET_SOCKETS_THREAD_COUNT` | Automatic; processor count when inline completions are enabled | `1`, `2`, `4`, `8`, up to processor count | Tune I/O poller count. Fewer pollers can reduce scheduling and cache overhead; too few can serialize processing. Values are decimal. |
| `DOTNET_gcServer` | varies by environment | `1` | Typically enabled by default for server workloads. Might improve the performance of desktop/console tools. |
| `DOTNET_GCDTargetTCP` | Effective target `2%` (configuration `0`) | `1` | Lower DATAS's target throughput-cost percentage. Encourages more heaps when GC cost exceeds the target. Only relevant with DATAS enabled. |
| `DOTNET_GCDGen0GrowthPercent` | Effective multiplier `100%` (configuration `0`) | `0xC8` | Scale DATAS's gen0 budget multiplier to 200% of its default. Trades memory for potentially fewer collections. Only relevant with DATAS enabled. |
| `DOTNET_GCHeapAffinitizeMask`, `DOTNET_GCNoAffinitize` | GC threads affinitized to all cores | A core mask, or `1` | Keep server GC threads on a subset of cores, or let them float, when the process doesn't own the whole machine. |
| `DOTNET_MaxVectorTBitWidth` | Automatic (`Vector<T>` is at most 256-bit) | `512` | Allow 512-bit `Vector<T>`. Decimal. |
| `DOTNET_JitMaxLocalsToTrack` | `0x400` | `0x10000` | Raise the JIT's tracked-locals limit for huge methods that hit it (see [Popular low-level problems](SKILL.md#popular-low-level-problems)). Increases JIT time and memory for such methods. NativeAOT: `<IlcArg Include="--codegenopt:JitMaxLocalsToTrack=10000" />` (hex, no `0x` prefix). |
| `DOTNET_ThreadPool_ForceMinWorkerThreads` | Processor count | e.g. `0x40` | Minimum worker threads created without delay. A stopgap for [thread pool starvation](#thread-pool-starvation) or bursty blocking work. |
| `DOTNET_TC_CallCountingDelayMs` | `100` ms; longer on a single processor | `0` | Only for short-lived console tools where JIT warmup takes too long: remove the tiering delay while retaining the normal call-count threshold. Can increase compilation work early in execution. |
| `DOTNET_TieredCompilation` | `1` | `0` | Alternative for short-lived console tools where JIT warmup takes too long: disable tiering and JIT optimized code on first use. Removes tiered warmup but disables dynamic PGO and can increase initial JIT cost. |
| `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT` | `0` | `1` | Disable ICU initialization and use invariant globalization (runtime counterpart of `<InvariantGlobalization>true</InvariantGlobalization>`). Helps startup and quick whole-process benchmarks when culture data is not needed, at the cost of invariant/ordinal behavior. |

Using NativeAOT or disabling tiered compilation via `DOTNET_TC_CallCountingDelayMs=0`/`DOTNET_TieredPGO=0`/`DOTNET_TieredCompilation=0` may significantly improve performance for short-lived console tools or benchmarks that measure the entire process rather than just steady-state execution.

# NativeAOT-specific tuning

Recommended reading: Microsoft's [Optimizing AOT deployments](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/optimizing) article, plus the runtime's [CPU instruction-set tuning guide](https://github.com/dotnet/runtime/blob/9da219572c1/src/coreclr/nativeaot/docs/optimizing.md). The latter describes implementation-specific options that can change between SDK versions.

> [!NOTE]
> These are publish-time MSBuild properties: republish for each experiment. NativeAOT has no JIT or tiered compilation, so the CoreCLR JIT/tiering environment variables above do not apply.

| MSBuild setting | Purpose and trade-offs |
| --- | --- |
| `-p:OptimizationPreference=Speed` | Optimize for execution time (`--Ot`) instead of the default size/speed balance. A good throughput experiment, but can increase executable size and instruction-cache pressure. Also applies the framework's static PGO data (`IlcPgoOptimize`). |
| `-p:OptimizationPreference=Size` | Optimize for executable size (`--Os`). Useful when distribution size or memory footprint matters more than peak throughput; measure the speed trade-off. |
| `-p:IlcInstructionSet=native` | Target instruction sets supported by the build machine's CPU. Useful for local benchmarks or homogeneous deployments; no cross-architecture compilation support, and the executable may not run on older CPUs. Use an explicit instruction-set baseline for heterogeneous deployments. |
| `-p:IlcInstructionSet=x86-64-v3` | The x64 equivalent: raise the baseline to AVX2-class CPUs (`x86-64-v4` adds AVX-512). The executable refuses to start on older CPUs. |
| `-p:IlcMaxVectorTBitWidth=512` | Widen `Vector<T>` (needs a matching instruction set). The compile-time counterpart of `DOTNET_MaxVectorTBitWidth`. |
| `-p:IlcInstructionSet=armv8.1-a` | If `IlcInstructionSet=native` is not acceptable for you, consider explicitly raising the baseline from ARMv8.0-A to ARMv8.1-A to include LSE (crucial for atomics-heavy workloads). |
| `-p:InvariantGlobalization=true` | Disable ICU and trim globalization code and native shims. Culture-sensitive operations switch to invariant/ordinal rules, so verify the output. |

```sh
dotnet publish -c Release -r linux-arm64 -p:PublishAot=true -p:OptimizationPreference=Speed -p:IlcInstructionSet=native
```

For quick whole-process benchmarks (e.g. short CLI runs), one-time ICU initialization can take several milliseconds and skew or dominate the measurement: even default number formatting or parsing (`Console.WriteLine(42)`, `int.Parse`) probes and loads native ICU libraries (`libicu*` / `icu.dll`) and resolves their symbols on first use. Disable ICU with `-p:InvariantGlobalization=true` (or `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1` on CoreCLR) whenever culture-specific behavior is not needed.

# General notes

- Consider filing a [dotnet/runtime](https://github.com/dotnet/runtime/issues) issue only for a clear, reproducible missed optimization in the JIT or libraries with meaningful measured impact. Check for duplicates, include a minimal repro and measurements, and obtain the user's approval before filing.
- Compare equivalent execution plans before blaming the language. Consider pairwise comparisons, stronger filtering, and verification requirements before tuning code generation.
- Don't draw conclusions about workloads from tiny synthetic benchmark results.