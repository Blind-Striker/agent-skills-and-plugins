---
name: deniz-dotnet-aspire.aspire-init
description: 'Add Aspire to a repo that has no AppHost: picks aspire new (new
  project) or aspire init (existing repo) and creates the AppHost skeleton. Use
  for "add Aspire" and the aspire-*-starter templates. If an AppHost exists, use
  aspireify for wiring.'
metadata:
  author: Microsoft
  version: 0.0.6
---

# Aspire Init

> **First-run only.** This skill owns the skeleton drop and template choice for repositories
> that do not yet have an Aspire AppHost. Once the skeleton is in place, hand off to
> [`deniz-dotnet-aspire.aspireify`](../deniz-dotnet-aspire.aspireify/SKILL.md) for the actual resource wiring.

## Prerequisites

| Requirement | Install |
|-------------|---------|
| .NET 10.0 SDK | https://dotnet.microsoft.com/download |
| Node.js `^20.19.0`, `^22.13.0`, or `>=24` (TypeScript AppHost) | https://nodejs.org |
| Go 1.26 or later (Go AppHost, Aspire 17.0 or later) | https://go.dev/dl/ |
| Aspire CLI (curl installer) | `curl -sSL https://aspire.dev/install.sh \| bash` |
| Aspire CLI (npm) | `npm install -g @microsoft/aspire-cli` |
| Aspire CLI (NativeAOT global tool) | `dotnet tool install -g Aspire.Cli` (.NET 10 required) |
| Diagnose missing prerequisites | `aspire doctor` |

> Aspire also supports Nix, Homebrew, WinGet, mise, and the curl/PowerShell installers.
> Use the installation method already owned by the user's environment.

## Detection

Activate **only** when adding Aspire to a workspace that does not yet have one. Confirm ALL
of the following before running `aspire init`:

| Signal | How to Detect | Meaning |
|--------|---------------|---------|
| No C# AppHost | No `.csproj` that references `Aspire.Hosting.AppHost` or `Aspire.AppHost.Sdk` | OK to init |
| No file-based AppHost | No `apphost.cs` with `#:package Aspire.Hosting.AppHost` or `#:sdk Aspire.AppHost.Sdk` | OK to init |
| No TypeScript AppHost | No current `apphost.mts` or legacy `apphost.ts` in the repo | OK to init |
| No Go AppHost | No `apphost.go` in the repo (a Go service with only `main.go` and `go.mod` is not an AppHost) | OK to init |
| No Aspire config | No `aspire.config.json` in repo root | OK to init |
| User intent | Explicit "add Aspire", "scaffold Aspire", "aspire init" | OK to init |

If **any** AppHost signal is already present, **do not run `aspire init`**. Route to
[`deniz-dotnet-aspire.aspireify`](../deniz-dotnet-aspire.aspireify/SKILL.md) (re-wire) or
[`deniz-dotnet-aspire.aspire-orchestration`](../deniz-dotnet-aspire.aspire-orchestration/SKILL.md) (lifecycle).

## Decision: `aspire new` vs `aspire init`

| Situation | Command | Why |
|-----------|---------|-----|
| Empty directory or brand-new project | `aspire new <template>` | Generates a full starter solution |
| Existing repo with services to model | `aspire init` | Drops minimal skeleton + `aspire.config.json` next to existing code |
| User wants a sample to learn from | `aspire new aspire-starter` | Includes ApiService + Web + ServiceDefaults |
| User wants the smallest possible scaffold | `aspire new aspire-empty` (C#), `aspire new aspire-ts-empty` (TS), or `aspire new aspire-go-empty` (Go, Aspire 17.0 or later) | No resources pre-wired |
| User wants Python services | `aspire new aspire-py-starter` (TypeScript AppHost drives Python) | **Not** `dotnet new` — that template was removed in 13.3 |
| User wants a Go AppHost with a Go API | `aspire new aspire-go-starter` (Aspire 17.0 or later) | Go AppHost + Redis + a Go `api` service; needs the Go toolchain |

See [references/templates.md](references/templates.md) for the complete template list and
options.

## Workflow A — `aspire new <template>` (new project)

For brand-new projects in an empty or non-existent directory:

1. Confirm prerequisites with `aspire doctor` if the CLI install is uncertain.
2. Pick a template from [references/templates.md](references/templates.md).
3. Run the template, append `--non-interactive` for agent flows:
   ```bash
   aspire new aspire-starter --name MyApp --output ./MyApp --non-interactive --suppress-agent-init
   ```
4. The new directory is fully wired by the template — **no aspireify handoff needed**.
5. Route to [`deniz-dotnet-aspire.aspire-orchestration`](../deniz-dotnet-aspire.aspire-orchestration/SKILL.md) for first run
   (`aspire start`).

## Workflow B — `aspire init` (existing repo)

For repositories that already contain services (Express API, .NET API, Python service, etc.)
and need an AppHost added alongside them:

1. Verify the [Detection](#detection) table — confirm **no** AppHost is present.
2. Run `aspire init`, choosing language explicitly for non-interactive flows:
   ```bash
   aspire init --language csharp --non-interactive --suppress-agent-init
   # or
   aspire init --language typescript --non-interactive --suppress-agent-init
   # or (Aspire 17.0 or later)
   aspire init --language go --non-interactive --suppress-agent-init
   ```
3. `aspire init` drops:
   - The AppHost skeleton (`apphost.cs` with `#:package` directives, `#:sdk` before 17.0, **or** `apphost.mts` with the
     generated `.aspire/modules/` folder, **or** `apphost.go` with a `go.mod` and the generated
     `.aspire/modules/` Go SDK)
   - AppHost configuration describing language + AppHost path
   - No agent setup, because of `--suppress-agent-init`. Without that flag `aspire init` and
     `aspire new` run it by default, also with `--non-interactive`. This plugin already has
     `aspireify`; in 17.0 the setup registers Microsoft's aspire-skills plugin, a second copy
     of these skills, and writes telemetry hooks to user-level agent settings. Leave the flag
     out only when the user asks for that setup. MCP is a separate opt-in; see the
     [`deniz-dotnet-aspire.aspire`](../deniz-dotnet-aspire.aspire/SKILL.md) router's *Skills vs. MCP* guidance.
4. **Hand off to `aspireify`** — `aspire init` does **not** wire resources, projects, or
   integrations on its own.
5. After `aspireify` finishes wiring, validate via `aspire start`
   ([`deniz-dotnet-aspire.aspire-orchestration`](../deniz-dotnet-aspire.aspire-orchestration/SKILL.md)).

In 13.5, a TypeScript init inside a repo that already has a root `package.json` creates a
nested `aspire-apphost/` package and points the root `aspire.config.json` at
`aspire-apphost/apphost.mts`. A solution-backed C# repo can receive a project-based AppHost;
new C# AppHosts enable `AspireUseCliBundle=true` by default. Preserve these generated choices.

A Go init (Aspire 17.0 or later) writes `apphost.go` and `go.mod` into the current directory.
If a `go.mod` is already there, it creates a nested `aspire-apphost/` module with its own
`go.work` and points the root `aspire.config.json` at `aspire-apphost/apphost.go`.
Choose `--language` for the language the user wants to write the AppHost in, not the language
of the services it orchestrates: a Go service in a C# or TypeScript repo does not call for a
Go AppHost. `aspireify` wires that service, preferring `AddGoApp` (`Aspire.Hosting.Go`):
preview from 13.4, stable from 17.0. A 13.x project needs approval to add a compatible
preview package; do not silently change its package family or channel.

See [references/init-workflow.md](references/init-workflow.md) for the full sequence
including what `aspire.config.json` contains and what to do if `aspire init` fails partway.

## Handoff Rules

| After `aspire init` / `aspire new` finishes... | Route To |
|------------------------------------------------|----------|
| Skeleton dropped, resources need wiring | → `deniz-dotnet-aspire.aspireify` skill (in-plugin or project-local) |
| Skeleton dropped, validate it starts | → `deniz-dotnet-aspire.aspire-orchestration` (run `aspire start`) |
| New project from template, ready to run | → `deniz-dotnet-aspire.aspire-orchestration` |
| User asks to deploy after init | → `deniz-dotnet-aspire.aspire-deployment` |
| User asks for logs/traces after init | → `deniz-dotnet-aspire.aspire-monitoring` |
| Existing AppHost detected — do NOT run init | → `deniz-dotnet-aspire.aspireify` (re-wire) or `deniz-dotnet-aspire.aspire-orchestration` (lifecycle) |

## Project-Local Skill Override

If `.agents/skills/aspire-init/SKILL.md` or a project-local `aspireify` skill exists, check
`aspire --version`.

- **Aspire 13.6 and earlier:** A project-local `aspire-init` skill is a legacy install from
  an older `aspire init` run. **Warn the user and defer to it**. The legacy project-local
  skill may carry repo-specific guidance that should not be overridden by this in-plugin
  skill. The project-local `aspireify` skill, installed by `aspire init`, takes precedence
  over the in-plugin `aspireify` for the same reason. Defer to that copy and warn.
- **Aspire 17.0 and later:** Aspire no longer updates them, so treat copies as stale unless
  the user says they maintain them. Use the plugin's skills, tell the user the copies are
  stale, and suggest deleting them
  unless they have edits they want to keep.

## Error Handling

| Symptom | Cause | Action |
|---------|-------|--------|
| `aspire init` reports AppHost already exists | Repo already has an AppHost | Stop. Route to `deniz-dotnet-aspire.aspireify` (re-wire) or `deniz-dotnet-aspire.aspire-orchestration` (lifecycle) |
| `aspire init` fails in non-interactive mode without `--language` | Multiple language paths available | Re-run with `--language csharp`, `--language typescript`, or `--language go` (Aspire 17.0 or later) |
| `aspire new` rejects `--output` path | Path exists and is non-empty | Use a different `--output` or empty the directory |
| `aspire` command not found | CLI not installed | `dotnet tool install -g Aspire.Cli` (.NET 10) or `curl -sSL https://aspire.dev/install.sh \| bash` |
| `aspire doctor` reports missing .NET 10 | SDK missing | Install .NET 10 SDK before retrying |
| `aspire init` succeeded but no MCP config was written | Expected in 13.6+ — chained agent setup does not offer MCP | Don't repair it. Configure MCP only when the user explicitly asks for it (`aspire agent init --mcp --skills none` on 13.6+) |
| Skeleton dropped but resources not wired | Expected — `aspire init` does not wire | Hand off to `deniz-dotnet-aspire.aspireify` |
| Existing TypeScript AppHost still uses `apphost.ts` | Legacy entry point and package graph | Hand off to `deniz-dotnet-aspire.aspire-orchestration`, which owns approval and `aspire update --migrate --yes --non-interactive`; return to deniz-dotnet-aspire.aspireify only for later source authoring |

## References

- [templates.md](references/templates.md) — `aspire new` templates and options
- [init-workflow.md](references/init-workflow.md) — `aspire init` flow, `aspire.config.json`
  layout, and `aspireify` handoff
- [aspire-13-5-breaking-changes.md](../deniz-dotnet-aspire.aspire/references/aspire-13-5-breaking-changes.md) —
  13.5 migrations, CLI-bundle behavior, and fixes for affected releases
