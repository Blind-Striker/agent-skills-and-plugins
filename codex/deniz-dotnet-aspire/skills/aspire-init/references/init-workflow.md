# `aspire init` Workflow

Reference for the `aspire init` flow on existing repositories. Source:
https://aspire.dev/reference/cli/commands/aspire-init/.

## What `aspire init` Does

`aspire init` initializes Aspire support in an existing repo or workspace. It scaffolds a
**minimal AppHost skeleton** plus an `aspire.config.json`, then optionally sets up the
**`aspireify`** agent skill so the AI coding agent can complete the wiring. Aspire 13.6 and
earlier install the skill. Aspire 17.0 and later register the aspire-skills plugin, which
includes it.

It does **not**:

- Wire resources, projects, or integrations into the AppHost
- Modify existing project files
- Change the repo's .NET SDK version (`global.json` is left alone)
- Trust the developer certificate (run `aspire certs trust` separately if needed)

## Command and Options

```bash
aspire init [options]
```

| Option | Purpose |
|--------|---------|
| `--language` | `csharp`, `typescript`, or `go` (Aspire 17.0 or later). Required in `--non-interactive` mode if more than one path is available |
| `--channel` | `stable` (default), `staging`, `daily` |
| `--skill-locations` | Aspire 13.6 and earlier. Comma-separated agent skill locations, `all`, or `none` |
| `--skills` | Comma-separated skills, `all`, or `none` |
| `--agents` | Aspire 17.0 and later. Comma-separated agent clients to configure |
| `--scope` | Aspire 17.0 and later. `project` (default) or `global` |
| `--suppress-agent-init` | Skip the agent setup that otherwise runs after init, also with `--non-interactive` |
| `--non-interactive` | **Required for agent execution.** Disables prompts and spinners |
| `--nologo` | Suppress startup banner / telemetry notice |
| `--banner` | Show the animated welcome banner |
| `-l, --log-level` | `Critical`, `Debug`, `Error`, `Information`, `None`, `Trace`, `Warning` |
| `--wait-for-debugger` | Pause until a debugger attaches |
| `-?, -h, --help` | Print help |

`--source` and `--version` are deprecated compatibility options and no longer affect
`aspire init`. Do not generate them in new commands.

## What Gets Dropped

### C# Path (`--language csharp`)

- **`apphost.cs`** — single-file AppHost using `#:package`, and before 17.0 `#:sdk Aspire.AppHost.Sdk`,
  directives. No `.csproj` is created in the file-based mode.
- Before 17.0, the generated AppHost opts into the 13.5 CLI bundle with
  `#:property AspireUseCliBundle=true`.
- **`aspire.config.json`** at repo root.

When a `.sln` or `.slnx` exists, `aspire init` can create a project-based AppHost and add it
to the solution instead of creating a single-file AppHost.

### TypeScript Path (`--language typescript`)

- **`apphost.mts`** at repo root, or under `aspire-apphost/` when the repo already has a
 root `package.json`.
- **`.aspire/modules/`** generated folder (do not edit by hand — regenerate with `aspire add`).
- **`aspire.config.json`** at repo root.

### Go Path (`--language go`, Aspire 17.0 or later)

- **`apphost.go`** and **`go.mod`** in the current directory. The `go.mod` has a `replace` that
  points the generated `apphost/modules/aspire` module at `./.aspire/modules`.
- **`.aspire/modules/`** generated Go SDK (do not edit by hand; regenerate with `aspire add`
  or `aspire restore`). The scaffolded `.gitignore` ignores `.aspire/`.
- **`aspire.config.json`** next to `apphost.go`, with `appHost.language` set to `go`.
- Its `packages` includes `Aspire.Hosting.Go` at the selected SDK version. The empty
  template uses the same scaffold; the starter additionally includes Redis. This relies
  on the stable Go hosting package shipping with 17.0, not a nonexistent stable 13.x package.

If the current directory already has a `go.mod`, these files go into a nested
`aspire-apphost/` module with its own `go.work`, and `aspire.config.json` stays in the current
directory. The existing `go.mod` stays untouched.

### `aspireify` Skill

Only without `--suppress-agent-init`, which the sequence below passes:

- **Aspire 13.6 and earlier:** A Markdown skill file is installed into the AI agent's skill
  directory, the same directory chosen by `aspire agent init` (e.g.,
  `.agents/skills/aspireify/`, `.github/skills/aspireify/`, `.claude/skills/aspireify/`, or
  `.opencode/skill/aspireify/`).
- **Aspire 17.0 and later:** Aspire registers the aspire-skills plugin, which includes
  `aspireify`, in the selected clients' settings, such as `.github/copilot/settings.json` or
  `.claude/settings.json`. OpenCode gets a skill catalog URL in `opencode.json`. The client
  fetches the content, so no local `aspireify/SKILL.md` is expected. Reload or restart the
  client before relying on it.
- The skill instructs the agent to scan the repo, propose a resource graph, edit the
  AppHost, and validate via `aspire start`.
- In 13.6+, the chained agent setup preselects the recommended skills (including
  `aspireify`) and does **not** offer Aspire MCP server configuration. No MCP config after a
  successful init is expected. Configure MCP only when the user explicitly asks, via
  standalone `aspire agent init --mcp --skills none` (13.6+).

## `aspire.config.json` Layout

| Field | Values | Meaning |
|-------|--------|---------|
| `appHost.language` | `"csharp"`, `"typescript/nodejs"`, or `"go"` | Which AppHost syntax to use |
| `appHost.path` | Path to AppHost file or directory | Where the AppHost lives |

C# has two sub-modes the agent may encounter:

- **Single-file** — `appHost.path` points at `apphost.cs`.
- **Full project** — `appHost.path` points at a directory containing a `.csproj` plus
  `Program.cs`. In solution-backed repos, full project mode lets the AppHost participate in IDE and solution workflows.

## End-to-End Sequence

1. **Pre-flight** — verify no AppHost already exists. If one does, stop and route to
   `$deniz-dotnet-aspire:aspireify` or `$deniz-dotnet-aspire:aspire-orchestration`.
2. **Run init**:
   ```bash
   aspire init --language <csharp|typescript|go> --non-interactive --suppress-agent-init
   ```
3. **Confirm artifacts** — verify `aspire.config.json` at the repo root, or in the new
   AppHost project's folder when C# init found a solution, resolve its `appHost.path` relative to
   that file, and confirm the selected `apphost.cs`, AppHost project, TypeScript `apphost.mts`,
   or Go `apphost.go` (next to its `go.mod`) exists there. For TypeScript and Go, also confirm
   the adjacent generated `.aspire/modules/`; do not assume the AppHost is at the repo root.
4. **Skip agent setup** — `aspireify` is in this plugin. Don't run `aspire agent init` to
   install it.
5. **Hand off to `aspireify`** for wiring:
   - Scan repo and discover existing projects, services, containers
   - Ask the user clarifying questions (which services to orchestrate, hardcoded ports,
     whether to map env vars or switch to Aspire service discovery)
   - Wire resources with `WithReference`, `WaitFor`, endpoints, volumes
   - Optionally configure OpenTelemetry
   - For a TypeScript AppHost toolchain problem, detect and preserve the repository's
     existing package-manager convention before recommending a dependency command
   - For a Go AppHost toolchain problem, check that `go version` runs and the toolchain
     satisfies the `go` directive in `go.mod` (the scaffold declares `go 1.26`)
   - Validate with a smoke-test `aspire start`
6. **Validate** — once `aspireify` finishes wiring, run `aspire start` (handled by
   `$deniz-dotnet-aspire:aspire-orchestration`) and confirm resources reach a healthy state.

## Project-Local Skill Precedence

In Aspire 13.6 and earlier, `aspire init` installs `aspireify` into the project's skill
directory when an agent skill location is detected. When a project-local
`.agents/skills/aspireify/SKILL.md` (or equivalent location) is present, **defer to it and
warn the user**. The project-local copy may carry repo-specific guidance.

The same precedence applies to a legacy `.agents/skills/aspire-init/SKILL.md` from older
`aspire init` runs: warn and defer.

On Aspire 17.0 and later, treat these copies as stale unless the user says they maintain
them. Use the plugin's skills, tell the user the copies are stale, and suggest deleting them
unless they have edits they want to keep.

## Failure Modes and Recovery

| Symptom | Cause | Recovery |
|---------|-------|----------|
| `aspire init` reports an AppHost already exists | Repo is already an Aspire app | Stop. Route to `$deniz-dotnet-aspire:aspireify` or `$deniz-dotnet-aspire:aspire-orchestration` |
| `aspire init` fails without `--language` in `--non-interactive` | CLI needs the language explicitly when prompts are disabled | Re-run with `--language csharp`, `--language typescript`, or `--language go` (Aspire 17.0 or later) |
| No MCP config after a successful init | Expected in 13.6+ — chained agent setup does not offer MCP | Leave as-is unless the user explicitly asks for MCP; then use `aspire agent init --mcp --skills none` (13.6+) |
| `apphost.cs` references a missing `#:package` | Channel mismatch or transient feed issue | Re-run with `--channel stable` (or `daily` for pre-release) |
| `aspire start` after wiring fails immediately | Wiring incomplete or wrong AppHost path | Re-invoke `$deniz-dotnet-aspire:aspireify`; confirm `aspire.config.json` `appHost.path` is correct |
| Existing TypeScript AppHost uses `apphost.ts` | Legacy entry point and package graph | Hand off to `$deniz-dotnet-aspire:aspire-orchestration`, which owns approval and `aspire update --migrate --yes --non-interactive`; return to $deniz-dotnet-aspire:aspireify only for later source authoring |

## Don't Do This

- **Don't run `aspire init` if any AppHost signal already exists** — it duplicates the
  skeleton and confuses subsequent tooling.
- **Don't edit `.aspire/modules/`** in TypeScript and Go AppHosts (the generated Go SDK lives
  there). Use `aspire add` to regenerate APIs; use `aspire restore` if files are missing.
- **Don't pick `--language go` because the repo contains Go services.** The AppHost language is
  the one the user wants to write the AppHost in; a Go service in a C# or TypeScript repo does
  not call for a Go AppHost.
- **Don't install the obsolete Aspire workload** (`dotnet workload install aspire`). Use
  `aspire init`, `aspire new`, or `aspire add` instead.
- **Don't perform the resource wiring inside this skill.** Hand off to `aspireify`. This
  skill's job ends when the skeleton and `aspire.config.json` are in place.
