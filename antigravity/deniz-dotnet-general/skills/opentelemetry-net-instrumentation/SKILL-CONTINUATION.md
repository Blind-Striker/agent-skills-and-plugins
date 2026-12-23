## Metrics

### Meter and Metrics Class Setup

```csharp
public sealed class OrderProcessingMetrics : IDisposable
{
    private readonly Meter meter = new("MyApp.OrderProcessing", "1.0.0");
    private readonly Histogram<double> processingDuration =
        meter.CreateHistogram<double>("myapp.order.processing.duration", unit: "s");
    private readonly Counter<long> itemsProcessed =
        meter.CreateCounter<long>("myapp.order.processing.count", unit: "{order}");

    public void Dispose() => meter.Dispose();
}
```

**Naming Conventions** (follow [OTel semantic conventions](https://opentelemetry.io/docs/specs/semconv/general/metrics/)):
- Singular names, nested hierarchy: `myapp.order.processing.duration`
- Define units (s, ms, {item}, {connection}); avoid technical suffixes (`_counter`, `_histogram`)
- Start with pre-1.0.0 version until adoption proven

### Meter Tags (Instrumentation Scope Attributes)

`MeterOptions.Tags` (.NET 8+) attaches attributes to the `Meter` itself. The OTel SDK exports them as [instrumentation scope attributes](https://opentelemetry.io/docs/specs/otel/common/instrumentation-scope/) and uses them in metric stream identity.

**Prefer the Resource for identity.** "Which service, host, cloud, or deployment produced this?" is a Resource question. The application configures the [Resource](sdk-resources-and-logs-reference.md#resources) once, and every signal carries it. Scope attributes are only on metrics from that meter, not on its traces or logs. Many backends also drop or flatten scope attributes on ingest.

Use meter tags only when the Resource cannot express the identity:

- **The library does not own the Resource.** Example: the Azure Functions host puts `cloud.*`, `service.name`, and `service.instance.id` on its host meter, because the user's code configures the OTel SDK and its Resource.
- **Several instances of one component run in one process.** Example: `Microsoft.Extensions.Caching.Memory` creates one meter per named cache with `dotnet.cache.name`. A process-wide Resource cannot tell the instances apart.

```csharp
// ✅ One meter per component instance, created through IMeterFactory
var meter = meterFactory.Create(new MeterOptions("MyLib.Cache")
{
    Version = "1.0.0",
    Tags = [new("mylib.cache.name", options.Name)] // identifies this instance only
});

// ❌ Resource data on a meter: the application already sets it on the Resource
var meter = new Meter(new MeterOptions("MyLib.Cache")
{
    Tags = [new("host.name", Environment.MachineName), new("service.name", "orders")]
});
```

**Rules**:
- Resource first. Use meter tags only when the Resource cannot express the identity, as in the cases above.
- Do not copy Resource attributes (`service.*`, `host.*`, `process.*`, `cloud.*`) to meter tags unless your library cannot affect the Resource. If you must do this, document it.
- Meter tags are constant for the meter's lifetime. Put per-measurement values on measurement tags (see [Metric Dimensions](#metric-dimensions)), not on the meter.
- Meter tags are part of stream identity. Two meters with the same name and different tags produce separate streams, so keep the set of tag values small and bounded.
- Create tagged meters through `IMeterFactory` so DI owns and disposes them.

### Instrument Type Overview

.NET provides 7 metric instrument types. Choose the right one for your measurement:

| Instrument | .NET API | Behavior | Typical Use |
|------------|---------|----------|-------------|
| **Counter** | `CreateCounter<T>` | Monotonically increasing | Request counts, error counts |
| **UpDownCounter** | `CreateUpDownCounter<T>` | Increases or decreases | Queue size, active connections |
| **Histogram** | `CreateHistogram<T>` | Distribution of values | Durations, response sizes |
| **Gauge** | `CreateGauge<T>` (.NET 9+) | Synchronous instant value | Current measurement recording |
| **ObservableCounter** | `CreateObservableCounter<T>` | Async callback, monotonic | Periodically polled totals |
| **ObservableGauge** | `CreateObservableGauge<T>` | Async callback, non-monotonic | CPU/memory usage |
| **ObservableUpDownCounter** | `CreateObservableUpDownCounter<T>` | Async callback, bi-directional | Active tasks by priority |

See [metrics-and-instruments-reference.md](metrics-and-instruments-reference.md) for full creation/recording examples and observable callback patterns.

### Metric Recording Method Naming

```csharp
// ✅ Action/outcome-based naming, separate methods per outcome
public void OrderProcessingSucceeded(string orderType, TimeSpan duration) { /* Record */ }
public void OrderProcessingFailed(string orderType, Exception ex, TimeSpan duration) { /* Record */ }
public void ConnectionOpened() => connectionsOpen.Add(1);
public void ConnectionClosed() => connectionsOpen.Add(-1);

// ❌ WRONG: Name after metric, confusing signature
public void RecordOrderProcessingDuration(...) { } // ❌ don't name after metric
public void RecordError(bool succeeded, Exception? ex) { } // ❌ confusing signature
```

**Rules**:
- Name after action/outcome (`OrderProcessingSucceeded`), NOT after metric (`RecordXxx`)
- Separate methods per outcome (avoid boolean flags + optional exceptions)
- Event-based naming for state changes: `ConnectionOpened()`, `ItemQueued()`

### Metric Dimensions

```csharp
// ✅ Low-cardinality, predefined dimensions
processingDuration.Record(duration.TotalSeconds,
    new KeyValuePair<string, object?>("myapp.order_type", orderType),  // bounded set
    new KeyValuePair<string, object?>("outcome", "success"));         // bounded set

// ❌ High-cardinality: unbounded values cause cardinality explosion
failureCount.Add(1, new KeyValuePair<string, object?>("order_id", orderId)); // ❌ unbounded
```

**Rules**:
- Dimensions MUST be predefined and low-cardinality (item type, queue name, outcome)
- Avoid unbounded values (each unique value = new time series row → cardinality explosion)
- High-cardinality dimensions MUST be opt-in configuration
- No sensitive or user-provided values (user names, email addresses, free text) as dimensions, even when bounded — every exported data point repeats them. Prefer low-cardinality identifiers such as type names, queue names, or a logical outcome.
- Consistent names across components: `myapp.region` means the same everywhere
- Users can enable [exemplars](https://opentelemetry.io/docs/languages/dotnet/metrics/exemplars/) for trace correlation (not via dimensions)

## Performance Requirements

Instrumentation MUST be cheap by default. Follow these rules to minimize overhead:

### Zero-Allocation Fast Path

```csharp
// ✅ CORRECT: Guard with cheap checks
if (ActivitySource.HasListeners())
{
    using var activity = ActivitySource.StartActivity("Operation");
    // ... expensive work
}

// ✅ CORRECT: Use TagList (struct) for metrics
var tags = new TagList
{
    { "myapp.order_type", orderType },
    { "outcome", "success" }
};
counter.Add(1, tags);
```

### Timing

```csharp
// ✅ Timestamp math (no allocation)
var startTime = Stopwatch.GetTimestamp();
try { await ProcessAsync(); }
finally { var duration = Stopwatch.GetElapsedTime(startTime); metrics.OrderProcessingSucceeded(orderType, duration); }

// ❌ Allocates: Stopwatch.StartNew() or IDisposable timing wrappers
```

**Rules**:
- Prefer `Stopwatch.GetTimestamp()` + `Stopwatch.GetElapsedTime(start)` — allocation-free on every runtime. `GetElapsedTime` needs .NET 7+; on older targets compute `(end - start) * TimeSpan.TicksPerSecond / Stopwatch.Frequency`.
- `Stopwatch.StartNew()` allocates a `Stopwatch` object. Since .NET 10 the JIT can stack-allocate it when the instance does not escape the method ([details](https://devblogs.microsoft.com/dotnet/performance-improvements-in-net-10/#diagnostics)), but that is a JIT optimization, not a guarantee — do not rely on it in hot paths or multi-targeted libraries.
- No class-based timing scopes (`using var _ = new MetricScope(...)`) in hot paths: they allocate on every call and add GC pressure for a small readability gain. If a helper is really needed, use a small `readonly struct` that implements `IDisposable` — `using` on a struct local calls `Dispose` without boxing.

```csharp
// ✅ Only if a helper is really needed: no heap allocation
readonly struct DurationScope(Histogram<double> histogram, TagList tags) : IDisposable
{
    private readonly long start = Stopwatch.GetTimestamp();
    public void Dispose() => histogram.Record(Stopwatch.GetElapsedTime(start).TotalSeconds, tags);
}
```

### Avoid Hidden Allocations

```csharp
// ❌ Allocates: string interpolation without IsAllDataRequested guard
activity?.SetTag("item", $"Processing {itemId}"); // ❌

// ✅ Guard expensive work behind IsAllDataRequested
if (activity?.IsAllDataRequested == true)
    activity.SetTag("item", $"Processing {itemId}");
```

**Rules**:
- No `Stopwatch.StartNew()` in hot paths (use `Stopwatch.GetTimestamp()`/`GetElapsedTime`, see [Timing](#timing))
- Prefer `TagList` (struct) over arrays/dictionaries. Do not build temporary `string`, `object[]`, or `Dictionary` instances just to assemble tags or log state — write tags directly.
- No LINQ, string interpolation, or async state machines in hot paths without guards
- Build span names and other derived strings only after you know a span exists (after the `null` check), not before `StartActivity`.
- No `record` / `record struct` for instrumentation helpers unless you need value equality or `with` expressions. Records generate equality, `GetHashCode`, `ToString`, and copy members you do not need, and a `record` (class) is a heap allocation. Use a plain `readonly struct` or a static method.

## Testing Requirements

### Span Tests

```csharp
[Test]
public async Task Should_create_processing_span_with_correct_parent()
{
    // Arrange
    using var parent = new Activity("Parent").Start();

    // Act
    await handler.Handle(item);

    // Assert
    var processingSpan = recordedActivities.Single(a => a.OperationName == "ProcessItem");
    Assert.AreEqual(parent.Id, processingSpan.ParentId);
    Assert.AreEqual("myapp.item_type", processingSpan.Tags.First().Key);
}

[Test]
public void Should_not_introduce_breaking_changes_to_span_names()
{
    // Ensures string values in span names are under test
    Assert.AreEqual("ProcessItem", MyFeature.SpanName);
}
```

**Rules**:
- Test which spans activities connect to
- Test string values (span names, tag names) to prevent breaking changes
- Remember: telemetry is part of public API

## Versioning

- Telemetry versioning decoupled from package version
- Use SemVer semantics
- Traces and Metrics use separate versions (evolve independently)
- Start with pre-1.0.0 version until adoption/usefulness proven

```csharp
private static readonly ActivitySource ActivitySource = new("MyApp.MyComponent", "0.9.0");
private readonly Meter meter = new("MyApp.MyComponent", "0.8.0");
```

## Logs

.NET logs integrate with OpenTelemetry through the built-in `ILogger` API. The OTel SDK provides `AddOpenTelemetry()` on the logging builder to collect, process, and export logs. Log records are automatically correlated with traces via `TraceId`/`SpanId`.

See [sdk-resources-and-logs-reference.md](sdk-resources-and-logs-reference.md) for full logs integration patterns including correlation, redaction, structured logging, and severity filtering.

## Reference Files

- [traces-and-propagation-reference.md](traces-and-propagation-reference.md): SpanKind deep dive with examples, Span Links (batch, scatter/gather, trace boundary), Context Propagation (W3C traceparent, DistributedContextPropagator, custom propagators), Baggage, and the full modern exception recording pattern.
- [metrics-and-instruments-reference.md](metrics-and-instruments-reference.md): All 7 metric instrument types with creation/recording code and when-to-use guidance, observable instrument callback patterns, dimensions deep dive, exemplars, aggregation defaults, and units.
- [sdk-resources-and-logs-reference.md](sdk-resources-and-logs-reference.md): SDK initialization (ASP.NET Core + Console), Resource configuration (ResourceBuilder, AddService, AddDetector, custom detectors), Exporters (OTLP, Console, Jaeger, Zipkin, Prometheus), Instrumentation Libraries, Sampling (built-in, custom, env vars, head/tail-based), Logs integration (ILogger, correlation, redaction, structured logging), and environment variable configuration.

## References

- [OTel Specification Overview](https://opentelemetry.io/docs/specs/otel/overview/)
- [OTel Semantic Conventions](https://opentelemetry.io/docs/specs/semconv/)
- [OTel Common Spec (AnyValue)](https://opentelemetry.io/docs/specs/otel/common/)
- [OTel Tracing SDK Spec](https://opentelemetry.io/docs/specs/otel/trace/sdk/)
- [OTel Metrics SDK Spec](https://opentelemetry.io/docs/specs/otel/metrics/sdk/)
- [OTel Logs Spec](https://opentelemetry.io/docs/specs/otel/logs/)
- [OTel Resource Spec](https://opentelemetry.io/docs/specs/otel/resource/)
- [OTel Context Spec](https://opentelemetry.io/docs/specs/otel/context/)
- [.NET Observability with OpenTelemetry (MS Learn)](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/observability-with-otel)
- [OTel .NET Manual Instrumentation](https://opentelemetry.io/docs/languages/dotnet/instrumentation/)
- [OTel .NET Metric Instruments](https://opentelemetry.io/docs/languages/dotnet/metrics/instruments/)
- [OTel .NET Sampling](https://opentelemetry.io/docs/languages/dotnet/sampling/)
- [OTel .NET Zero-Code Instrumentation](https://opentelemetry.io/docs/zero-code/net/)