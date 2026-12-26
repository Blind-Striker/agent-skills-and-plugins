# Roadmap

Date: 2026-12-26

Operational document: current orientation, next work, open decisions, known gaps, and deferred work.
It shrinks as work lands and is not a chronology. Current mechanics live in
[architecture](architecture/), working practice in [engineering](engineering/), rationale in
[ADRs](adr/), and dated proof in [research](research/) and
[experiment records](../experiments/harness-invocation/records/README.md).

## Current State

- The curation manifests pass through one common assembly and emit matching Claude Code Plugins,
  OpenCode Module Bundles, native Codex Plugins, and native Antigravity Plugins, plus both repository
  marketplaces. Module versions, item posture, source pins, transformations, exclusions, and reasons
  live in [`curation/*.yaml`](../curation/), the submodule pins, and the generated
  [ledger](ledger.json), not in this roadmap.
- OpenCode 2 is the only OpenCode target
  ([runtime](architecture/distribution-and-installation.md#target-opencode-runtime),
  [emission](architecture/transformation-and-emission.md#opencode)).
- The Antigravity Plugins fit the skill budget on `agy` 1.5.31 and 1.6.2. App and IDE behavior and
  full-estate runtime compliance remain unmeasured
  ([research](research/antigravity-native-plugin-and-skill-surfaces.md)).
- The Grok Build CLI installs the Claude Code Plugins unchanged; there is no `grok/` tree
  ([distribution](architecture/distribution-and-installation.md#grok-build-distribution),
  [research](research/grok-build-native-plugin-surface.md)).
- The current Release Package is the
  [latest Release](https://github.com/Blind-Striker/agent-skills-and-plugins/releases/latest). Each
  Release has a [record](../experiments/harness-invocation/records/). Releases through
  `installer-v0.3.0` are schema-1 snapshots with OpenCode 1 shapes.
- The operator's separate machine-configuration repository owns installation on each machine, the
  real-profile discovery method, and new per-machine rollout records. This repository keeps Package
  release records and preserves existing rollout records as historical evidence.
- The repository is public with MIT licensing for original work, source-specific notices and exact
  upstream license copies, a public noreply marketplace contact, least-privilege secret and
  machine-path CI checks, private vulnerability reporting, and an explicit personal/no-SLA boundary.
- Aspire CLI, TypeScript, testing, and package examples remain intentionally upstream-owned. Build,
  generation, and linking do not prove every example in a consumer environment; this is an accepted
  public limitation, not a claim to repair by silently forking the bodies.

### For the next upstream sync

- `dotnet/skills`: compare the pages that this repository wrote itself, `run-tests`,
  `coverage-analysis`, `test-evidence`, and `detect-static-dependencies`; an upstream correction does
  not reach them by itself.
- `dotnet-skills`: `opentelemetry-net-instrumentation`'s exporter guard is reported as
  [Aaronontheweb/dotnet-skills#98](https://github.com/Aaronontheweb/dotnet-skills/issues/98), open. It
  still holds for OpenTelemetry .NET 1.22.0. Check whether the patch can shrink; retiring it is the
  curator's decision.
- `aspire-skills`: drop the corrections for Aspire 17.0 that upstream carries by then.
- `mattpocock-skills`: its dispatching skills start subagents with a fresh context window, and
  `requesting-code-review` says the same; the superpowers dispatchers do not yet.

## Next Up

1. **Autonomy panel, after its mini-pilot.** The [autonomy panel](../experiments/harness-invocation/autonomy-panel.md)
   ran 96 Sol sessions through dispatch on 2026-10-20 (records not yet written): on small, fully
   named tasks Sol neither stopped early nor overbuilt, with or without a persistence block and
   under the operator's real OpenCode config, while an arm carrying an old-style repository approval
   gate (category list plus approval words) stopped 15 of 18 times with "Reply go". Next: write the
   pilot record, then run the open-ended tasks of the scope-fence arms. The panel starts its runs
   with the removed dispatcher, so a new session needs `dispatch.cs` from the tag
   `installer-v0.23.0`, or another way to start them.

2. **Claude plugin-shipped workflows.** Claude Code runs a saved Workflow script that a plugin ships
   in its `workflows/` directory as `/<plugin>:<meta.name>`
   ([Claude docs](https://code.claude.com/docs/en/workflows#distribute-a-workflow-in-a-plugin)), so a
   repeatable playbook such as the [curation sanity panel](agents/curation-sanity-panel.md) or an
   independent review could ship as `/deniz-process:<name>`. The build has no authored source or
   Claude emitter path for workflow scripts yet. Open question for the curator, not decided: the
   surface is Claude-only, so what answers the "same standard in every harness" rule
   ([ADR-0007](adr/0007-control-beats-fidelity.md), "All harnesses, every time")? One candidate:
   Claude Code gets the scripted form, and OpenCode, Codex, and Antigravity get a model-driven
   form of the same playbook.
3. **Refine composition-selection guidance only after more runtime evidence.** ADR-0005 now owns
   required and forbidden initiation capabilities, but it does not claim that descriptions reliably
   cause model selection. Namespaced body facts prove deterministic existence and audience
   reachability once a source runs, but do not make it run. Descriptions provide probabilistic
   selection pressure and can reach work with no explicit caller. The current candidate rule is:
   load-bearing composition uses guarded body facts; opportunistic passive knowledge can use honest
   descriptions; ceremonies need a human surface. Promote it to a durable decision only when another
   bounded runtime sample confirms the trade-off. Evidence remains in
   [skill-invocation-across-harnesses.md](research/skill-invocation-across-harnesses.md) and
   [skill-framework-landscape.md](research/skill-framework-landscape.md).
4. **Interview Antigravity:** which skills does it see, and which one would it open for a fixed set of
   requests? Claude Code, OpenCode, Codex and T3 Code's Grok Build have answered.
5. **Compare product and test lines** in the repositories that use these skills, about 2026-12-31: did
   the rule "prove every change, keep a test only for its own defect" change what agents add?
6. **Check `dotnet-devcert-trust` against .NET 10,** does `dotnet dev-certs https --trust` do on Linux
   what the skill still teaches by hand?
7. **A larger trial of written plans,** 18 plans, was agreed and not started. The
   [reason beside `writing-plans`](../curation/deniz-process.yaml) holds the small trial of 2026-12-26.
8. **`uno-reverse`,** a skill idea that was postponed and never tried.

## Known Gaps

- **T3 Code does not load Antigravity Plugins by itself:** T3 0.1.16 and 0.1.17 leave
  `~/.gemini/config/plugins` out of the profile they give `agy`. A link to that folder solves it
  ([distribution](architecture/distribution-and-installation.md#antigravity-in-t3-code)), but it is not
  yet confirmed in a real T3 thread, and the open upstream change `pingdotgg/t3code#39082` can break it on
  Linux and macOS.
- **Shorter descriptions on Grok are not tested with a Grok model:** the texts were compared with
  Claude Sonnet 5.5 only
  ([research](research/skill-description-length.md)).
- **T3 Code's Grok Build provider:** it runs the Cursor SDK and reads `~/.cursor/plugins`, not the Grok
  CLI's plugins. On 2026-12-24 a Grok 4.7 thread there listed all 94 skills that a model could start,
  and named the expected skill for 16 of 16 requests. That is what the model said, not observed use.
  Each description reached it cut at about 309 characters. From which folder the provider loaded the
  skills is unmeasured.
- **Antigravity proof:** A repeatable full-estate discovery and invocation panel
  is still needed for generated Plugins, including model handoffs and both native agents.
- **Windows bulk Apply can crash a running OpenCode 2 server:** on v2.0.23 an isolated server died
  with a Bun segmentation fault in its file watcher during a full-estate install or remove in 4 of
  33 sessions, all with the lab on the system volume
  ([bulk-Apply record](../experiments/harness-invocation/records/2026-10-09-opencode2-bulk-apply-windows.md)).
  The fault is upstream (`anomalyco/opencode#47505`) and the Apply itself always completed. The
  installer's mitigation is a warning after a Windows Apply that changed files, owned by
  [distribution canon](architecture/distribution-and-installation.md#target-opencode-runtime); it
  never stops or blocks on OpenCode, and reopening `opencode` restarts a stopped service. Four
  real-profile update Applies on each of the Windows workstation and the Linux host left the running
  service up ([v0.5.0](../experiments/harness-invocation/records/2026-10-11-v0.5.0-rollout.md),
  [v0.6.0](../experiments/harness-invocation/records/2026-10-12-v0.6.0-rollout.md),
  [v0.7.0](../experiments/harness-invocation/records/2026-10-12-v0.7.0-rollout.md), and
  [v0.7.1](../experiments/harness-invocation/records/2026-10-12-v0.7.1-rollout.md) rollout records);
  four samples each are not a rate, and a Linux failure rate is not measured.
- **Earlier schema-1 Releases have no upgrade path:** the Packages of Releases through
  `installer-v0.3.0` ship schema-1 Bundles in OpenCode 1 shapes, and the installer, from the
  checkout or a Release from `installer-v0.4.0` on, refuses schema-1 Install state with no
  compatibility reader. A
  user of such a Release has no supported route to schema-2 output; the real-profile migration is a
  recorded one-off, not a product path.
- **Selection dependency automation:** schema-2 manifests and Install state record `requiredModules`.
  Plan presence-checks the final Selection and does not automatically add, cascade-remove, or
  range-resolve Modules. Cross-version item/API compatibility is not claimed. See
  [distribution and installation](architecture/distribution-and-installation.md#full-estate-versus-installed-selection);
  the automation is [deferred](#deferred).
- **Codex catalog pressure is real:** every call in the 117-skill Luna panel warned that descriptions
  were shortened to fit the skills context budget. The tested explicit, implicit, manual, handoff,
  reference, and generated-skill paths passed, but that bounded panel is not proof for every skill,
  model, or future catalog size. The listing budgets of both Claude Code and Codex are measured in
  the [catalog-budget record](../experiments/harness-invocation/records/2026-10-11-skill-catalog-budgets.md).
  A proposed 190-character validation gate was cancelled because of its maintenance cost. The 38
  descriptions of more than 400 characters were shortened later, and the five longest again on
  2026-12-26, because Codex 0.179.0 accepts no skill budget above 10,000 tokens and cut them at about
  367 characters ([research](research/skill-description-length.md#update-2026-12-26-codex-and-the-five-longest-descriptions)). The per-machine Claude Code and Codex budget raises stay;
  their configuration belongs to the operator's separate machine-configuration repository.
  OpenCode has no listing budget.
  Since 2026-12-26 `validate` accepts at most 400 characters for a skill that a model can start; the
  shared 1,024-character limit is unchanged. Residual truncation remains a known limitation, not an
  active task.
- **Codex update re-enables a disabled plugin:** on Codex CLI 0.153.4, upgrading an installed
  plugin with `codex plugin add <plugin>@deniz-skills` set a plugin the user had disabled back to
  `enabled = true` in the Codex configuration; the rollout restored the line by hand
  ([rollout record](../experiments/harness-invocation/records/2026-10-09-opencode2-rollout.md)). The
  behavior is upstream; the README's Codex section documents installation only and names no update
  step or re-disable check.
- **Codex distribution coverage is intentionally split:** native Plugins cover Codex CLI and Codex
  in ChatGPT desktop, not the Codex IDE extension. IDE coverage would need a separately owned
  standalone-skill transport. Same-machine CLI/app-server custom-marketplace state sharing is
  measured; visual Desktop UI behavior, cross-device synchronization, and public OpenAI
  universal-directory submission remain separate distribution work, not requirements for repository
  marketplace installation.
- **Case-sensitive fact scan:** capitalized namespaced spellings can evade the lowercase scanner.
- **Bare references outside the handoff templates are review-only:** ordinary names, "see the `x`
  skill" references, routing hints without the word `skill`, unbackticked imperatives such as
  "invoke the writing-plans skill", and "Hand off to `x`" (`aspire-init` to
  `aspireify`) are candidates, not build state. Promote load-bearing cases through an authored
  namespaced fact and matching dependency; the next recut of that item is the natural point.
- **Ledger-history names need Git history:** a shallow or archived checkout knows only the names
  its history holds; a name deleted before any ledger listed it is unknown; a renamed taken item
  keeps only its output name
  ([references and linking](architecture/references-and-linking.md#proof-boundary-and-current-limits)).
- **`path:line` claims:** `../x/SKILL.md:42` is read as one path and does not resolve
  ([references and linking](architecture/references-and-linking.md#proof-boundary-and-current-limits)).
- **Harness phrasing is partly measured:** on one model, the rendered OpenCode skill-tool sentence
  in `deniz-process.grill-me` was followed
  ([record](../experiments/harness-invocation/records/2026-10-09-opencode2-manual-skill.md)), and
  Codex followed a fixture ``Invoke `$plugin:skill` `` handoff and the rendered
  `$deniz-process:grill-me` handoff
  ([record](../experiments/harness-invocation/records/2026-10-09-codex-rendered-handoff.md)).
  Neither rendered handoff is isolated as the cause of the load: its target `grilling` is an auto
  skill that triggers on "grill", a no-token "Grill me" prompt loaded it on Codex, and the OpenCode
  control dropped that word together with the attachment. Closing this needs, on each harness, a
  rendered handoff fixture whose source and target share no trigger words. No run covers the
  `Subagent (general)` dispatch label, the rendered unbackticked `general-purpose subagent`, or
  the tool-free Codex dispatch wording, which names no tool although Codex CLI 0.153.4 ships
  `spawn_agent` on by default
  ([references and linking](architecture/references-and-linking.md#harness-phrasing)).
- **Linker cause text is skill-specific:** an unreachable command or agent target can receive the
  right verdict with the wrong `disable-model-invocation` explanation.
- **Manifest keys outside the grammar are ignored:** `loadManifest` in
  [`tools/lib/manifest.ts`](../tools/lib/manifest.ts) rejects an unknown key only inside an
  `original_skills` declaration, and `checkHarnessFiles` rejects an unknown harness key inside any
  `harness_files` mapping, on a curated item and an original skill alike. An unknown top-level or
  item key, such as a misspelled `invocation`, is silently ignored.
- **Clean-fixture debt is filtered by finding name:** split the fixture so tests prove those findings
  still exist instead of tolerating their disappearance.
- **Full-file overlays have no replay:** an upstream move under a full-file overlay is reviewed
  through the `--bless` diff and ported by hand, as W5 ported `ask-deniz`, `requesting-code-review`,
  `systematic-debugging`, and `test-driven-development`.
- **W5's runtime paths are unmeasured:** `implement-spec` creates each implementer's worktree with
  git where the harness gives a subagent none, which OpenCode 2 does not, and no run has exercised
  that path. Codex runs its implementers through `spawn_agent`, on by default in Codex CLI
  0.153.4, but no run has exercised `implement-spec` or the two-reviewer dispatch of
  `requesting-code-review` there either.
- **Consumer repositories set up before W5 keep the old layout:** `setup-matt-pocock-skills`, run
  again, offers to `git mv` an old `CONTEXT.md` or `CONTEXT-MAP.md` to its `GLOSSARY` name, but
  an `## Agent skills` block in `CLAUDE.md` stays. The new run writes its block to
  `AGENTS.md` and leaves the old one in `CLAUDE.md`, so remove that block from `CLAUDE.md` by hand;
  otherwise Claude Code sees two `## Agent skills` blocks once `CLAUDE.md` imports `AGENTS.md`.
- **`to-tickets` sub-issues are GitHub-only upstream:** the GitLab and local tracker templates name
  no sub-issue operation, and the rule against modifying a parent issue sits beside the operation
  that attaches its sub-issues. Both are upstream's; neither is patched.
- **Scanner layout blind spots:** grouped commands and agents are missed, while nested component
  directories can be double-counted.
- **Overlay mode drift:** overlay locks hash bytes but not executable mode.
- **Symlink-boundary patches:** emitted copies skip symlinks while `git apply` cannot patch through
  them.
- **Frontmatter override on an owned body:** an override on an item with no `body:` is stamped and
  stops the build when upstream moves, but one on an item with `body:` is guarded only by that
  overlay's or patch's stamps, so an overlay or patch that never touches `SKILL.md` leaves it
  unguarded. Every current override on such an item sits on a body that stamps `SKILL.md`.
- **Description content beyond length:** the build and `validate` check the rendered
  1,024-character description limit in every tree; whether a tag or angle-bracket rule for
  descriptions should be checked too, and where its boundary lies, is still open. At the current
  pins a tag-only rule would flag two descriptions, both from dotnet-skills:
  `modern-csharp-coding-standards` and `r3-reactive-extensions`.
- **Aspireify activation tension remains upstream-owned:**
  `external/aspire-skills/skills/aspireify/SKILL.md` advertises integration/authoring and toolchain
  work while its Detection section still requires an unwired AppHost and its header says one-time.
  The reviewed update preserves this inherited runtime scope rather than widening it through a
  curation patch.
- **Module version bumps are policy-only:** emitted bytes can move under an unchanged curator version;
  the Bundle digest detects it, but validation does not enforce the human-facing version rule.
- **Inventory descriptions truncate silently:** long descriptions stop at 140 characters without an
  ellipsis marker.
- **Test-project scaffolding repair is uncovered:** `test-authoring`, which holds upstream's
  scaffolding, stays excluded, and no taken item adds a missing project reference or registers a test
  project in its solution.
- **`dotnet-agent-skills` has no release-shaped current pin:** its rolling tool tag and stale v1.0.0
  are not suitable boundaries, so each sync is a reviewed hold-or-main-commit decision.
- **Non-empty `hooks.include` is unsupported:** implement it only for a concrete wanted hook.
- **Frontmatter reserialization adds drift:** passthrough skills are parsed and emitted, not promised
  byte-identical to upstream.
- **Runtime proof remains bounded:** links prove existence and audience reachability, not model
  selection, instruction following, or permission behavior.

## Deferred

Out of scope until there is a concrete need: OpenCode agent permission mapping; emitting OpenCode
skill permission rules, which needs configuration mutation; Cursor and Gemini outputs; automated or
scheduled upstream sync; the Blazor and MAUI skill estates; specialist mobile diagnostics; NuGet
trusted-publishing guidance; and packaging this repository's documentation structure as an original
skill.

- **Iteration 2: dependency automation:** automatic dependency installation, cascade remove, and
  version-range resolution. These three workstreams belong to the follow-up iteration, not the
  first feature. Selection/Ownership semantics, user approval for automatic changes, and version
  constraint/conflict policy must be designed in that iteration rather than assumed by the first.
  Deferred because the estate is five Modules with one publisher and one installer: Plan already
  refuses an incomplete Selection and names each missing Module, and the automation would serve
  only the OpenCode installer. Reopen when someone other than the curator installs the estate, or
  when the Module count makes hand Selection error-prone.
- **MCP servers:** this repository ships and registers none, in any harness. dotnet/skills
  registers its BinlogMcp server at its own plugin level, as an auto-downloaded prerelease, and that
  registration does not travel with curated items; OpenCode would also need an installer change to
  own an `opencode.json` fragment. The curator's estate registers its servers at user level on each
  harness, `binlog` among them. Bodies use a connected server first: the `msbuild` skill queries a
  binlog through it, and the kept specialists that lead with it do the same. Each falls back to
  text-log replay where no server is connected or it fails to start, which still happens outside
  the estate and when a repository's SDK or NuGet settings block the server's `dotnet dnx` launch.
- **.NET 11 skills:** .NET 11 reached general availability (11.0.0, SDK 11.0.100). General takes
  `process-api-net11` and `system-text-json-net11` as `auto` and `migrate-dotnet10-to-dotnet11`
  as `manual`, curator's call. `system-text-json-net11`'s run-the-program proof applies to a
  requested sample only. The migration's upstream text covers GA; its one-line patch allows the two
  official breaking-change lists for what it does not cover.
- **OpenSpec:** parked after the [OpenSpec evaluation](research/openspec-evaluation.md): nothing
  recorded calls for it, and the one gap it fills, a behaviour spec that outlives the merge, is
  absent by this repository's own [plan lifecycle](engineering/documentation.md#handovers-and-plans).
  Reopen when:
  - the curator decides some behaviour spec should outlive the merge; then revisit that lifecycle
    rule, decide where living specs sit beside `GLOSSARY.md` and the ADRs, and choose between
    borrowing WHEN/THEN scenarios through an overlay and curating OpenSpec's skills as `manual`
    items;
  - a real repository needs it, with several contributors or agents changing the same capabilities
    over months; evaluate it in a throwaway sandbox first, then curate its skills;
  - Iteration 2 (Deferred) lands, which lowers the cost of curating its
    skills;
  - OpenSpec adds an invocation control to its skill generator and moves to skills-only delivery
    ([#2022](https://github.com/Fission-AI/OpenSpec/issues/2022)); skills-only alone is not enough,
    because on OpenCode it removes the only way to start a workflow on purpose;
  - upstream slows down, for example with a stable 2.x skill contract, so sync cost drops; or
  - superpowers or `mattpocock-skills` adopt living or delta specs, which makes it an ordinary
    sync-review decision.
- **Keyword-injected orchestration (design B):** deferred. A `manual` skill is already a one-token trigger in every
  harness, so the only gain is a standing session mode outside Claude Code. OpenCode would need a
  plugin file, which the installer may not own without an ADR that widens
  [installer ownership](architecture/distribution-and-installation.md#destination-selection-and-ownership);
  Codex would need emitted plugin hooks, a hook script, each user's trust in that hook, and the
  Legacy plugin manifest format, since the Agent Plugins format skips plugin hooks. Revisit only if
  the curator wants a standing session mode in OpenCode or Codex
  ([evidence](research/claude-ultracode-and-orchestration-ports.md#port-designs)).
