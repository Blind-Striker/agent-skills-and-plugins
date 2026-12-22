# deniz-skills

Personal, opinionated multi-harness skill collection. It exists for my own workflow rather than as a
general-purpose framework or supported product. I keep it public because the curation engine, the .NET
selections, or the recorded transformation decisions may still be useful to someone else.

Upstream skill repositories live as submodules in `external/`; curation manifests in
`curation/*.yaml` select and transform what gets packaged into the `deniz-*` Claude Code Plugins in
`plugins/`, same-named OpenCode Module Bundles in `opencode/`, Codex Plugins in `codex/`, and
Antigravity Plugins in `antigravity/`.

Working in this repo, human or agent, starts at [AGENTS.md](AGENTS.md): the contract and the map of
where everything else lives.

For a quick human-facing route through the mature process and general .NET sets, see the
[skills cheatsheet](docs/cheatsheet.md). Its item-level source of truth remains the curation manifests.

## Why this mix

`deniz-process` is a transformed personal mix, not either upstream framework wholesale. At the
current pins it takes all 15 Superpowers skills and 24 of Matt Pocock's 38 scanned skills directly;
Matt's TDD, debugging, and code-review material is folded into three corresponding
Superpowers-based skills, while 11 other Matt skills are excluded. Superpowers supplies most of the
plan, build, and verify spine; Matt supplies mostly human-started ceremonies plus routing,
domain/design, research, and teaching tools. The Superpowers SessionStart bootstrap is not shipped,
and ASD-STE100 contributes one additional controlled-English skill. Exact item decisions and reasons remain beside the items in
[`curation/deniz-process.yaml`](curation/deniz-process.yaml).

`deniz-coordination` holds coordination
([ADR-0009](docs/adr/0009-coordination-ships-in-its-own-module.md)): `coordinator`, the mode you or a
lead's brief ask for to make the agent own a task and hand its work to other agents;
`delegating-to-worker-models`, written from the field runs and controlled comparison in the
[worker-model delegation research](docs/research/worker-model-delegation.md), which names no model;
`model-profiles`, one curator's profiles of the models they delegate to, used only when you name it; `harness`, a dispatcher
shipped as the source of a .NET file-based app, for Claude Code, Codex, and Antigravity; `t3-delegation`, how the
craft runs on T3 Code's delegation tools; and `verified-waves`,
written here from the approaches in the
[orchestration research](docs/research/claude-ultracode-and-orchestration-ports.md#adopted-approaches-curator-approved),
for OpenCode, Codex, and Antigravity. Each skill ships only to the harnesses it serves
([ADR-0010](docs/adr/0010-per-harness-item-emission.md)). Running the harness needs a .NET 10 SDK; no
other Module ships code that needs one.

## How it works

Authored transformation inputs live in `curation/*.yaml` (what to take and how to customize it),
`curation/attribution.json` (where redistributed sources and licenses come from), `overlays/`
(patches or owned replacement files), and `skills/` (original skills, each declared under
`original_skills` in its Module's manifest).
`npm run build` regenerates committed `plugins/`, `opencode/`, `codex/`, `antigravity/`, and `dist/` output. Never
edit those generated trees directly. The Claude and Codex repository marketplaces are generated at
`.claude-plugin/marketplace.json` and `.agents/plugins/marketplace.json`.

The generated `docs/inventory.md` is the scanner-visible catalog for the initialized upstream pins.
It is evidence and a starting index for curation, not an absolute substitute for the upstream source
or scanner behavior. Current product mechanics live in
[transformation and emission](docs/architecture/transformation-and-emission.md),
[references and linking](docs/architecture/references-and-linking.md), and
[distribution and installation](docs/architecture/distribution-and-installation.md).

## What the curation compiler does

This repository is more than a directory of copied skills. Its authored inputs and generated outputs
form a small compiler and installer pipeline:

```text
pinned upstream repos + original skills
  -> inventory + curator intent + patches/overlays
  -> preflight + transformation + reference localization/linking
  -> common assembled items
  -> Claude Code Plugins + OpenCode Module Bundles + Codex Plugins + Antigravity Plugins
  -> native Plugin installation or transactional OpenCode Native-tree installation
```

- Every scanner-visible upstream item receives an explicit take, merge, transform, or exclude
  decision with the reason beside it.
- A curated item can be renamed, stripped of runtime-irrelevant files, given target-fit metadata and
  invocation, or emitted in another supported artifact shape. Native commands and agents are kept;
  source skills can also become commands or agents.
- `auto`, `manual`, and `both` are harness-neutral intent. Claude Code receives native invocation
  flags. OpenCode 2 receives one artifact per item at its `<plugin>.<name>` ID: a skill, unless
  curation chose `as: command` or `as: agent`. A `manual` skill carries
  `opencode/autoinvoke: false`, so the model is not offered it and the user attaches it with
  `@<plugin>.<name>`; `both` is one plain skill, and no body is parked. The generated
  [ledger](docs/ledger.json) records the current skills, invocation posture, and subagents. Codex
  receives a skill, with a
  native explicit-only policy for `manual`. Codex keeps explicit invocation available for `auto`
  because its native skill surface has no implicit-only posture. Antigravity emits native skills and
  subagents; commands become manual skills, and `manual` skills are hidden from the model list.
- Surgical patches, owned overlays, and declared multi-source merges are stamped against their
  upstream inputs. Reviewed upstream drift blocks generation until it is deliberately reconciled or
  re-blessed.
- Neutral namespaced references are localized independently for each harness. The linker checks
  target existence, model/user reachability, two-way `depends_on` symmetry, and transformation-caused
  path breakage. Codex receives native `$plugin:skill` references without losing the neutral
  model-edge versus user-pointer distinction in the generated ledger.
- Preflight aggregates source, identity, collision, conversion, and attribution failures before old
  generated output is deleted. The deterministic ledger makes invocation, shape, dependencies,
  dropped metadata, and emitted artifacts reviewable as data.
- Every OpenCode Bundle carries a schema-2 manifest of final paths, SHA-256 hashes, executable-mode
  claims, required Modules, source-specific notices, and exact upstream license texts. The Module
  digest covers that file set and requirement list. Install state is the same schema-2 format.
  Packages of earlier Releases are schema-1 historical snapshots in OpenCode 1 shapes with no
  upgrade path; see the Release recipe below.
- The OpenCode installer verifies those Bundles and composes a selected Native tree through a
  zero-write Plan followed by explicit Apply. Ownership, collisions, local modifications, locking,
  crash recovery, rollback, and post-commit finalization fail closed rather than taking over files.
- `npm run sync` is a deliberate pin-move workflow that reports source deletion/rename, posture and
  frontmatter movement, merge-source drift, and candidate reference changes for human review.

Current limitations are stated rather than hidden: source command/agent-to-resolved-skill
conversion, per-harness body overlays, automatic Selection expansion, cross-version item/API
compatibility, and runtime model behavior are not claimed. Codex does adapt resolved commands and
agents into skills while retaining their selected dependency closure. Checkout schema-2 planning
checks that recorded required Modules are present in the Selection. See the linked architecture documents and
[roadmap](docs/ROADMAP.md) for the exact proof boundaries.

## Sources and credits

The collection currently draws from [Superpowers](https://github.com/obra/superpowers) by Jesse
Vincent, [Matt Pocock's skills](https://github.com/mattpocock/skills),
[dotnet-skills](https://github.com/Aaronontheweb/dotnet-skills) by Aaron Stannard,
[Microsoft's Aspire skills](https://github.com/microsoft/aspire-skills),
[the .NET agent skills](https://github.com/dotnet/skills),
[ASD-STE100 skill](https://github.com/danyuchn/asd-ste100-skill) by Dustin Yuchen Teng,
[Ponytail](https://github.com/DietrichGebert/ponytail) by Dietrich Gebert, and
[Blazing Fast .NET](https://github.com/EgorBo/BlazingFastDotnet) by Egor Bogatov. `pr`'s
Summary guidance comes from [HumanLayer's `show-me`](https://github.com/humanlayer/skills).

This repository's original work is MIT licensed. Each generated Claude Plugin, OpenCode Bundle, Codex Plugin, and
Antigravity Plugin carries its exact source-specific license texts. See [LICENSE](LICENSE) and
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Setup

Requires Node.js >= 24 (the tooling runs TypeScript directly via `node`).

```bash
git clone --recurse-submodules https://github.com/Blind-Striker/agent-skills-and-plugins.git
npm install
```

Already cloned without submodules? `git submodule update --init --recursive`.
Authoring commands that inspect or regenerate from upstream (`build`, `inventory`, `eject`, `sync`,
and `validate`) require initialized submodules and refuse an empty submodule directory. The OpenCode
installer consumes already built Bundles from the checkout or Package; it does not read upstream
worktrees.

## Commands

| Command | Purpose |
|---|---|
| `npm run build` | Compile manifests + overlays + own skills into committed `plugins/`, `opencode/`, `codex/`, `antigravity/`, marketplaces, and installer `dist/` output |
| `npm run inventory` | Regenerate `docs/inventory.md` catalog |
| `npm run eject -- <plugin> <name> [--patch [--rebase]] [--bless]` | Copy an item to `overlays/` for body editing, reopen a patch on current upstream, or bless reviewed upstream drift |
| `npm run sync [submodule]` | Update submodule(s), report impact on curated items |
| `npm run validate` | Link the built trees: references resolve and are reachable, `depends_on` matches the bodies, plus sources, frontmatter, collisions, overlay wiring, file modes, marketplace |
| `npm run verify:package -- <package.tgz>` | Verify an exact Package's payload, Bundle hashes, and tar executable modes before publication |
| `npm run check:public-safety` | Reject Gmail identities and user/workspace machine paths in current authored and generated files |
| `npm run install:opencode -- <action>` | Plan or Apply global OpenCode Module installation from this checkout |
| `npm test` | Run the tooling test suite (a `pretest` guard fails if the glob stops finding it) |
| `npm run typecheck` | Type-check `tools/` with `tsc --noEmit` |
| `npm run lint` / `npm run format` | Biome lint / general formatting; see `biome.json` for the exact exclusions |

`npm run format:check` is the non-writing variant of `format`, used by CI.
Generated harness output is excluded from the general Biome pass, while `npm run build` formats the
committed installer JavaScript in `dist/`; `biome.json` is authoritative for the exact exclusions.

Build output is committed. CI rebuilds and fails if `plugins/`, `opencode/`, `codex/`, `antigravity/`, `dist/`,
either marketplace, `docs/inventory.md`, or `docs/ledger.json` differs from what is
checked in, so run `npm run build && npm run inventory` and commit the result
with any curation change or submodule bump. The build compiles the installer to
`dist/` and formats that committed JavaScript; consumers do not compile it.
`docs/ledger.json` is the resolved state of every curated item and original skill
per harness (invocation, artifacts, references, dropped keys); its diff is how a
posture change, yours or upstream's, shows up in review.

## Consuming

Claude Code: `/plugin marketplace add Blind-Striker/agent-skills-and-plugins` then install `deniz-*`
plugins. Once a `deniz-*` plugin covers an upstream source, uninstall the
upstream plugin (avoid duplicate similar skills). General, Akka, and Dispatch need other plugins
installed beside them in every harness; the requirement table is under
[OpenCode from this checkout](#opencode-from-this-checkout).

### Antigravity

Install a Module directly from the GitHub subfolder (replace `<module>` with a `deniz-*` name):

```bash
agy plugin install https://github.com/Blind-Striker/agent-skills-and-plugins/tree/master/antigravity/<module>
```

For zero-copy discovery from a local checkout, add its absolute plugin directory to
`~/.gemini/config/plugins.json`, preserving any existing entries:

```json
{ "entries": [{ "path": "<absolute-checkout-path>/antigravity/deniz-process" }] }
```

Repeat an entry for each desired Module. `agy plugin list --json` lists installed plugins, not
manifest-discovered entries. Install required Modules yourself as listed in the
[requirement table](#opencode-from-this-checkout).

All five Modules fit in the skill budget of `agy` 1.5.31 and 1.6.2.

T3 Code gives `agy` a private profile and does not pass on the plugins in `~/.gemini/config/plugins`
(measured for T3 0.1.16). To get them there, link that folder into the profile once. `<profile>` is the
folder under `~/.t3/userdata/providers/antigravity/`; T3 creates it when the provider first runs, and
each Antigravity provider instance has its own.

```bash
ln -s ~/.gemini/config/plugins <profile>/config/plugins
```

```powershell
New-Item -ItemType Junction -Path "<profile>\config\plugins" -Target "$HOME\.gemini\config\plugins"
```

`agy` does not create a `config/plugins` folder there itself. If one exists, look at it before you
replace it. Read the
[T3 limits](docs/architecture/distribution-and-installation.md#antigravity-in-t3-code) before you update
T3 Code: a pending T3 change can break this link on Linux and macOS. The evidence is in the
[research](docs/research/antigravity-native-plugin-and-skill-surfaces.md).

### Grok Build

The Grok Build CLI installs the Claude Code Plugins from this repository as they are:

```bash
grok plugin marketplace add Blind-Striker/agent-skills-and-plugins
grok plugin install deniz-process --trust
```

Repeat the second command for each Module you want, and install required Modules yourself as listed in
the [requirement table](#opencode-from-this-checkout). Run `grok plugin update` to update them: only
interactive sessions update on their own.

Grok also loads the plugins, hooks, and MCP servers of a Claude profile in `~/.claude`. To keep that
profile out, or to read about the known limits, see
[distribution](docs/architecture/distribution-and-installation.md#grok-build-distribution).

### Codex from this repository marketplace

Codex CLI and Codex in the ChatGPT desktop app support the generated repository marketplace. Add
the Git marketplace, inspect the available entries, and install a same-named plugin; start a new CLI
session before expecting newly installed skills to appear:

```bash
codex plugin marketplace add https://github.com/Blind-Striker/agent-skills-and-plugins --json
codex plugin list --available --json
codex plugin add deniz-process@deniz-skills --json
```

Each plugin contains only native Codex skills and its own `.codex-plugin/plugin.json`. Commands and
agents selected by curation are adapted to skills rather than shipped in compatibility directories.
The Codex IDE extension does not currently load Plugins, and this repository does not install native
`.codex/agents/*.toml` custom agents. Isolated CLI marketplace installation of all four plugins is
[measured](experiments/harness-invocation/records/2026-09-07-codex-plugin-structural.md). A separate
[Luna panel](experiments/harness-invocation/records/2026-09-07-codex-plugin-behaviour.md) measures
explicit and implicit invocation, manual suppression, cross-skill handoff, bundled references, an
uninstalled negative control, and two generated-skill paths. The installed 117-skill catalog caused
description-shortening warnings on every call, so the result is bounded evidence rather than a
guarantee for every skill or model. The public GitHub marketplace's add, list, install, upgrade, and
cleanup path is also [measured](experiments/harness-invocation/records/2026-09-07-codex-remote-marketplace.md).
On one Windows machine, the default Codex profile also shared that custom Git marketplace and
plugin state in both directions between CLI and a fresh app-server; the
[desktop-backend/CLI record](experiments/harness-invocation/records/2026-09-07-codex-desktop-cli-plugin-sharing.md)
does not claim cross-device synchronization or visual Desktop UI behavior.

### OpenCode from this checkout

The installer composes selected Modules into OpenCode's global Native tree. A mutating action is a
zero-write Plan unless `--yes` is present; `--yes` acquires the lock and recomputes the Plan before
Apply.

```bash
# Plan, then Apply one or more Modules
npm run install:opencode -- install --module deniz-process
npm run install:opencode -- install --module deniz-process --yes

# Or select every Module
npm run install:opencode -- install --all
npm run install:opencode -- install --all --yes

# Inspect, reconcile the persisted Selection, or remove from it
npm run install:opencode -- status
npm run install:opencode -- update
npm run install:opencode -- update --yes
npm run install:opencode -- remove --module deniz-process
npm run install:opencode -- remove --module deniz-process --yes
```

Bundles and the installer, from the checkout or the current Release Package, require schema 2; they
do not read the schema-1 Packages of earlier Releases. Plan refuses a final Selection that omits a Module another selected Module records
as required. That check is presence-only: it does not add missing Modules, compare versions, or
claim item/API compatibility. `status` reports recorded Selection dependency findings separately
from proposed Update dependency findings and exits nonzero for an incomplete recorded Selection even
when a proposed Update would repair it. `--all` remains a complete Selection. A named subset is
accepted when every Module it records as required is present in the Selection after the request,
including Modules added by that same request; requirements need not already be selected before the
request. `--yes` recomputes under the lock and never reapplies a previously printed Plan. A
finding-free metadata-only Plan still commits next Install state. Interrupted Apply rolls back
exact prior bytes or finalizes already-committed state; schema-1 Install-state evidence is refused.

The build derives each Module's required Modules from the `depends_on` of its items and original
skills and records them in its Bundle manifest. The checkout's Bundles record:

| Module | Requires |
|---|---|
| `deniz-process` | none |
| `deniz-dotnet-general` | `deniz-dotnet-aspire`, `deniz-process` |
| `deniz-dotnet-akka` | `deniz-dotnet-aspire`, `deniz-dotnet-general` |
| `deniz-dotnet-aspire` | none |
| `deniz-coordination` | `deniz-process` |

General requires Process for two reasons: `code-testing` hands a repair or flaky-test request to
Process's `systematic-debugging`, and `writing-tunit-tests` hands what to test, and in what order,
to Process's `test-driven-development`. Coordination requires Process because
`delegating-to-worker-models` sends the coordinator's own review read to Process's
`requesting-code-review`. So the installer refuses a Selection that has General without Aspire and
Process, Akka without Aspire and General, or Coordination without Process. Claude Code, Codex, and Antigravity
install each Plugin on its own, and these Plugins declare no requirement there, so install the
required Plugins yourself: `deniz-process` and `deniz-dotnet-aspire` alongside
`deniz-dotnet-general`, `deniz-dotnet-aspire` and `deniz-dotnet-general` alongside
`deniz-dotnet-akka`, and `deniz-process` alongside `deniz-coordination`.

The first installer-owned Apply requires a manual clean start. Uninstall package adapters that
shadow the same names, then move or remove old manually staged copies named by the Plan. Existing
files are Unowned Collisions: there is no force, reset, legacy migration, project-local target, or
JSON-config mutation. Preserve unrelated global configuration and artifacts. Once Install state
exists, do not delete it; restore or resolve any reported Local modification or State drift before
retrying.

### OpenCode from a Release Package

Package 0.23.0 is being prepared with Process 0.15.9, General 0.19.3, Akka 0.5.0, Aspire 0.7.3, and
Coordination 0.3.6. The verified recipe below remains on the last published Release until the new asset
passes publication checks. For the current recipe after publication, use the
[repository README](https://github.com/Blind-Striker/agent-skills-and-plugins#opencode-from-a-release-package).

The current Package is attached to GitHub Release `installer-v0.22.0`, targeting commit `3cf6f80`.
It carries OpenCode 2 Bundles: Process 0.15.6, General 0.19.1, Akka 0.5.0, Aspire 0.7.2, and
Coordination 0.3.3. `delegating-to-worker-models` and `verified-waves` moved from Process into
Coordination in Package 0.13.0, so a Selection that uses either one adds `deniz-coordination`. The Bundles
need OpenCode 2 at v2.0.4 or later; OpenCode 1 is not supported and there is no compatibility layer.
It was built on Linux and verified through manifest-backed tar-mode checks, zero-write Plan, Apply,
status, and a remote re-download. Verify its repository-recorded SHA-256 before first execution. The
digest detects replacement or corruption but cannot prevent an authorized re-upload. The Package is
an npm-format transport artifact, not an npm publication or Git package install:

```powershell
$download = Join-Path $env:TEMP "deniz-skills-installer-v0.22.0"
New-Item -ItemType Directory -Path $download -Force | Out-Null
gh release download installer-v0.22.0 --repo Blind-Striker/agent-skills-and-plugins `
  --pattern "deniz-agent-skills-0.22.0.tgz" --dir $download
$package = Join-Path $download "deniz-agent-skills-0.22.0.tgz"
$expected = "102f2db3e38a5925535e7e833cdd04bce6e24e24f6e22c56c7dac099d7ced5e8"
$actual = (Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actual -ne $expected) { throw "downloaded Package SHA-256 mismatch: $actual" }

# Plan, then Apply
npm exec --yes --package $package '--' deniz-skills install --all
npm exec --yes --package $package '--' deniz-skills install --all --yes
npm exec --yes --package $package '--' deniz-skills status
```

Keep the `'--'` quoted in PowerShell. When `npm` resolves to the `npm.ps1` shim, PowerShell consumes
a bare `--`, so npm takes the installer's `--all`, `--yes`, or `--module` as its own options: an
Apply then silently stays a Plan and `remove --all` is refused. The same applies to the checkout's
`npm run install:opencode -- ...` commands. A POSIX shell or `npm.cmd` passes a bare `--` through.

Release Packages use the same `install`, `update`, `remove`, module-selection, Plan, and Apply grammar
shown for the checkout. The installer writes to the one global config root OpenCode 2 reads:
`OPENCODE_CONFIG_DIR` when it is set and non-empty, otherwise `$XDG_CONFIG_HOME/opencode`, otherwise
`~/.config/opencode`. A relative `OPENCODE_CONFIG_DIR` is refused. Run the installer with the same
`OPENCODE_CONFIG_DIR` as the OpenCode that should read the Modules; there is no project-local target.
On Windows, an Apply that changed files ends with a warning that a running OpenCode background
service may have stopped ([`anomalyco/opencode#47505`](https://github.com/anomalyco/opencode/issues/47505));
reopening `opencode` restarts it. A Destination that holds Install state from an earlier schema-1
Release is refused, and there is no supported upgrade path from it. Current boundaries and lifecycle
mechanics are in [distribution and installation](docs/architecture/distribution-and-installation.md);
the dated [adapter research](docs/research/harness-adapters.md) and
[experiment protocol](experiments/harness-invocation/protocol.md) retain measured evidence and its
verification method. The exact asset identity and source-snapshot boundary are in the
[v0.22.0 release record](experiments/harness-invocation/records/2026-11-23-opencode-installer-v0.22.0.md).

## Limits and support

This repository has no compatibility or response-time SLA. Reproducible repository bugs may be
reported through GitHub Issues. Do not post suspected vulnerabilities, credentials, or secrets in a
public issue; follow [SECURITY.md](SECURITY.md).

Generation and linking prove emitted bytes, declared references, and the checks described in the
engineering documentation. They do not prove that every upstream Aspire CLI, TypeScript, testing, or
package example works in every consumer environment. Those examples remain intentionally
upstream-owned rather than locally forked to manufacture a stronger claim.
