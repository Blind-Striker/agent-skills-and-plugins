# Transformation and emission

Date: 2026-11-20

## Responsibility

This document owns the current compile-time mechanics: how authored inputs become separate Claude
Code, OpenCode, Codex, and Antigravity artifacts, where body ownership sits, and where compilation hands off to
installation and runtime. Distribution terms retain the precise meanings in
[`GLOSSARY.md`](../../GLOSSARY.md); manifest grammar and authoring choices remain in
[`curation/SCHEMA.md`](../../curation/SCHEMA.md).

The rationale is split across the ADRs: [ADR-0001](../adr/0001-submodule-manifest-overlay-architecture.md)
explains the source/overlay/generated boundary, [ADR-0002](../adr/0002-multi-harness-output.md) explains
separate harness-native output, [ADR-0005](../adr/0005-invocation-intent-in-the-manifest.md) explains
the neutral invocation dial, and [ADR-0006](../adr/0006-output-is-a-transformation.md) with
[ADR-0007](../adr/0007-control-beats-fidelity.md) explains why the result is judged by curated intent
rather than upstream fidelity.

This document states the decided OpenCode 2 emission. Where the implementation has not caught up,
the gap and its responsible files are tracked in [`docs/ROADMAP.md`](../ROADMAP.md#known-gaps).

## The three phases

The product crosses three distinct phases:

1. **Compile-time transformation.** `external/`, `curation/`, `overlays/`, and any original
   `skills/` are resolved into committed Claude Plugin, OpenCode Bundle, Codex Plugin, and Antigravity Plugin trees.
   Invocation, shape, frontmatter, body ownership, reference spelling, and target fit are settled
   here.
2. **Install-time composition.** The OpenCode installer verifies ready-made Bundles and composes the
   selected files into the global Native tree without parsing or adapting their content. Claude Code
   installs the independently emitted Plugins through its marketplace, and Codex installs its own
   Plugins through `.agents/plugins/marketplace.json`. Antigravity installs or discovers its native
   Plugins independently. OpenCode composition is
   owned by [Distribution and installation](distribution-and-installation.md).
3. **Skill runtime.** A harness discovers or invokes the installed artifact, and its shipped
   instructions run. Work a skill performs in the consumer repository, including its own setup
   wizard or file conventions, belongs to runtime; the compiler does not pre-execute or redesign it.

The repository therefore owns both compilation and its shipped OpenCode installer, but neither
phase reinterprets a skill after emission.

## Authored and generated boundaries

- Upstream worktrees under `external/` are scanned but never authored into. Curation manifests,
  `curation/attribution.json`, overlays and their lock, original skills with their
  [`original_skills`](../../curation/SCHEMA.md#original_skills) declarations, and the root license
  and notice are the authored transformation layer.
- `plugins/`, `opencode/`, `codex/`, `antigravity/`, `dist/`, `.claude-plugin/marketplace.json`,
  `.agents/plugins/marketplace.json`, `docs/inventory.md`, and `docs/ledger.json` are generated and
  committed. They are review surfaces and consumable output, not edit surfaces.
- One curation manifest produces one same-named Claude Plugin, OpenCode Module, Codex Plugin, and
  Antigravity Plugin.
  Each marketplace points at its native Plugin tree; the Bundle keeps the Module's `skills/`,
  `commands/`, and `agents/` paths separate until installation.
- Every skill, curated or original, is parsed and serialized even when no body override is present.
  The compiler promises byte identity neither with upstream nor with an original skill's authored
  file; the Bundle's post-emission bytes establish the later installation identity.

## Resolution and body assembly

Name resolution follows `item.name` -> scanned component name -> source basename; kind resolution
follows `item.as` -> scanned component type -> `skill`. **The scanned source type is therefore the
default when `as:` is absent, never a binding authority.** An explicit shape can replace it. The
current resolver is [`resolveItem`](../../tools/lib/resolve.ts), while the scanner's
source-kind classification is [`scanSubmodule`](../../tools/lib/scan.ts#L69-L106).

A submodule whose only skill lives at its repository root uses the submodule name as its source
address and namespace fallback; its `SKILL.md` remains the component document. Upstream `.git`
metadata is never copied into output, including the machine-path gitdir file a submodule root
contains. Item-level `omit` continues to own runtime files such as installation-only READMEs.

Upstream frontmatter is read leniently in one case: a top-level plain value that holds `: ` unquoted,
which strict YAML rejects as a nested mapping, is read again with that value quoted, and the
emitters write it back as valid YAML ([`parseDoc`](../../tools/lib/frontmatter.ts)). An original
skill's frontmatter is authored here and stays strict.

Current implementation support is narrower than the design dial: skill-to-command and
skill-to-agent conversions work, but command-to-skill and agent-to-skill conversions stop in
preflight. That is a current compiler limit, not a rule that upstream kind should govern curation.

Identity preflight runs before generated output is deleted. It rejects duplicate `plugin.name`
values, a name that breaks the portable-name rule, duplicate kind/name identities within one
manifest, same-plugin collisions in Codex's flattened skill namespace, and a bare output name
claimed twice anywhere in the repository, whatever its kind and including names claimed by
original skills. Only a real directory under `skills/<plugin>/` claims a name; a symlink in its
place claims none and is reported by the original-skill preflight below. The naming and uniqueness
rules themselves, and why bare names stay unique, are owned by
[`curation/SCHEMA.md`](../../curation/SCHEMA.md). Every OpenCode ID carries its Module, so
OpenCode destinations cannot collide across Modules; the repository-wide bare-name check is what
protects the bare-name keys of `depends_on`, the linker, and `requiredModules` derivation. The checks
are [`collectIdentityProblems`](../../tools/lib/resolve.ts), reached through `collectProblems`, and
[`collectCodexEmissionProblems`](../../tools/lib/codex-plugin.ts), both called by
[`buildAll`](../../tools/build.ts) ahead of the delete. The same preflight pairs every original-skill
directory with exactly one declaration and rejects a missing `SKILL.md`, a frontmatter that does not
parse, a `name` that differs from its directory, an authored invocation key of any harness or Codex
policy file, and a symlink in place of a directory
([`collectOriginalSkillProblems`](../../tools/lib/own-skills.ts)); `validate` runs it too and
reports the same problems as errors. Validation separately reports when an
original skill would be copied last and silently overwrite a curated skill of the same name in
emitted output (check L7 in [`validateRepo`](../../tools/validate.ts)).

The compiler assembles a body in this order:

1. Load every manifest and scan every initialized upstream before touching generated trees.
2. Resolve all identities, sources, overlay locks, merge-source stamps, patch applicability, omitted
   patch targets, and unsupported conversions. Problems are aggregated before the previous Plugin
   and Bundle trees are deleted.
3. Copy the source while omitting declared paths and skipping symlinks; prune directories emptied by
   omission.
4. Apply the shared full-file overlay or skill patch, then merge frontmatter and force the resolved
   output identity last ([`normalizePrimary`](../../tools/lib/assemble.ts)).
5. Add each declared original skill to the same neutral assembly with its declared intent, in the one
   list of a Module's items that [`declaredItems`](../../tools/lib/resolve.ts) gives, then let each
   emitter write its own artifact tree, metadata, and marketplace.

Each non-excluded primary or merge source must have an entry in `curation/attribution.json`. After
body assembly, the build copies the repository `LICENSE`, writes a source-specific
`THIRD_PARTY_NOTICES.md`, and copies each used upstream license byte-for-byte under
`third_party/<source>/LICENSE` in the Claude Plugin, OpenCode Bundle, Codex Plugin, and Antigravity
Plugin. Bundle
manifests hash these distribution files with the rest of the final Bundle.

The fail-before-delete and emit order are explicit in [`buildAll`](../../tools/build.ts), with
per-item assembly in [`assembleItems`](../../tools/lib/assemble.ts). Overlay hashes guard every upstream-backed file the
owned body uses, including declared merge inputs; additions with no upstream counterpart are not
pretended to have an upstream stamp. This is review ownership, not a content dependency lock.

There is one neutral assembled item for all four targets. It retains the full selected dependency
closure even when the resolved Claude/OpenCode kind is a single-file command or agent. `body: patch`,
`body: overlay`, `omit`, and `merged_from` all act once before harness emission. The internal
temporary assembly is pipeline state, not another output format, and no finalized target tree is
another target's source. The repository does **not** express a per-target body overlay. Two seams
are per target. Localization's closed harness phrasing renders the skill-tool call sentence and
the subagent-dispatch words for each harness, and OpenCode's and Antigravity's todo instructions as Markdown-checklist
wording, from upstream's Claude wording, and rewords nothing else
([References and linking](references-and-linking.md#harness-phrasing)). An item's or an original
skill's [`harness_files`](../../curation/SCHEMA.md#harness_files) select, for one output path, a
whole assembled file per harness, such as each harness's own tool notes; the emitters place them
(`placeHarnessFiles` in [`tools/lib/harness-files.ts`](../../tools/lib/harness-files.ts)) right
after copying the assembly, so each tree is localized with only its own file. When target fit
requires irreconcilable prose beyond those two seams, that is a named capability gap rather than
permission to hand-edit one generated tree.

## Harness emission

The four emitters consume the same pre-localization assembly and make target decisions
independently. They filter frontmatter, choose native artifact shape and invocation policy, and
rewrite their own copies. Each places an item's or an original skill's `harness_files` for its own
harness right after copying the skill folder, after a preflight that stops the build before any
deletion when a mapped source is missing from the assembly or the output path is already taken
(`collectHarnessFileProblems`). Final Claude, OpenCode, Codex, or Antigravity output is never mirrored into
another target. See [`buildAll`](../../tools/build.ts) and
[`assembleItems`](../../tools/lib/assemble.ts).

An item or original skill whose [`harnesses`](../../curation/SCHEMA.md#harnesses) leaves a harness
out is assembled once like any other, and that harness's emitter skips it
([ADR-0010](../adr/0010-per-harness-item-emission.md)). Its tree gets no artifact, marketplace or
Bundle entry, or ledger row for the item, and each emitter's preflight reads only the items its tree
ships (`emitsTo` in [`tools/lib/manifest.ts`](../../tools/lib/manifest.ts)). A Module that would ship
nothing to some harness stops the build before any deletion (`collectCoverageProblems`).

### Claude Code

A resolved skill remains one Plugin skill. If invocation is absent, upstream Claude invocation
frontmatter passes through. A stated invocation replaces both Claude invocation keys: `auto` writes
`user-invocable: false`, `manual` writes `disable-model-invocation: true`, and `both` writes neither.
Commands and agents use their native Plugin paths. Invocation on those resolved shapes does not
alter Claude output, although Codex consumes the same intent after adapting them to skills.

The compiler forces a skill's frontmatter name to its output directory name and an agent's name to
its output file identity. This keeps generated identity, localization, and review state aligned.

A skill or command then keeps only the keys of Claude Code's skill frontmatter reference, which
includes the Agent Skills fields `license`, `compatibility`, and `metadata` that Claude Code accepts
without acting on. An agent keeps only the keys of its subagent reference, less `hooks`,
`mcpServers`, `permissionMode`, and `initialPrompt`, which Claude Code ignores in an agent a plugin
ships. Every other key, such as an upstream `invocable`, `version`, or `tags`, is dropped and
reported by the build, as in the other emitters (`CLAUDE_SKILL_KEYS` and `CLAUDE_AGENT_KEYS` in
[`tools/build.ts`](../../tools/build.ts)). An original skill takes the same adaptation as a curated
skill. Its [declaration](../../curation/SCHEMA.md#original_skills) always states an invocation, so
the declaration writes its Claude invocation keys, and its SKILL.md may author neither key
(`CLAUDE_INVOCATION_KEYS` in [`tools/lib/claude-target.ts`](../../tools/lib/claude-target.ts)).

### OpenCode

The OpenCode emitter writes OpenCode 2 output. The shapes below need OpenCode 2 at v2.0.4 or later:
that release is the first in which skills are no longer slash commands, and the hiding key used for
`manual` works from v2.0.0. The runtime target, the measured version, and the unsupported OpenCode 1
line are owned by
[Distribution and installation](distribution-and-installation.md#target-opencode-runtime).

**Identity and paths.** Every OpenCode ID is `<plugin>.<name>`; the naming rule is owned by
[`curation/SCHEMA.md`](../../curation/SCHEMA.md). The Bundle places each artifact under that ID:

| Resolved shape | Bundle path | User invocation |
|---|---|---|
| skill | `skills/<plugin>.<name>/SKILL.md`, with the item's surviving files below that folder | `@<plugin>.<name>`, or the `/skills` dialog |
| command | `commands/<plugin>.<name>.md` | `/<plugin>.<name>` |
| agent | `agents/<plugin>.<name>.md` | `@<plugin>.<name>` |

OpenCode 2 derives a skill ID only from the skill's leaf folder name, so the namespace must sit in
that folder name; a nested `skills/<plugin>/<name>/SKILL.md` would register the bare `<name>`
(`packages/core/src/config/plugin/skill-file.ts:45-48` at `anomalyco/opencode@0fd7e28`). A command
or agent name comes from its file path. A skill's frontmatter `name` is forced to the same
namespaced ID: OpenCode treats `name` as a display label and shows the model both the ID and the
label, so a bare label would lead the model to call an ID that does not exist. The rendered
reference spelling, including the rewrite of sibling-item climbs and item-root `skills/<name>/`
paths to these folder names in every bundled text file, is owned by
[References and linking](references-and-linking.md#localization).

**Invocation selects frontmatter, never shape.** An item whose resolved shape is a skill emits
exactly one skill folder, whatever its invocation, and nothing under `commands/`:

- `auto` emits a skill that is advertised to the model. OpenCode 2 has no switch that makes a skill
  model-only, so the user can also attach it with `@<plugin>.<name>`; that explicit path is a native
  capability `auto` leaves unspecified, as in Codex.
- `manual` emits the same skill with `metadata: {"opencode/autoinvoke": false}` merged into any
  metadata the document already carries; a `metadata` value that is not a mapping stops the build
  before any output is deleted (`collectOpenCodeEmissionProblems` in
  [`tools/lib/opencode-target.ts`](../../tools/lib/opencode-target.ts)). As in Codex, this means **not offered to the model**: the
  model is not offered the skill, the user attaches it with `@<plugin>.<name>` or the `/skills`
  dialog, and the skill tool can still load the registered ID if the model learns it. The accepted
  rationale is in [ADR-0005](../adr/0005-invocation-intent-in-the-manifest.md). Measured on
  v2.0.23 ([record](../../experiments/harness-invocation/records/2026-10-09-opencode2-manual-skill.md)):
  the hidden skill is absent from the skill guidance the model is offered, an `@` attachment puts
  its body in the user message, and an explicit instruction to load the exact ID loads it. A looser
  mention of the ID loads it only sometimes, because the model trusts its offered list.
- `both` emits one plain skill, advertised and attachable, with no duplicate command.
- Absent invocation passes upstream posture through. An upstream `disable-model-invocation: true`
  is rendered with the same `opencode/autoinvoke: false` metadata key, not passed through, because
  OpenCode 2 honors `disable-model-invocation` only from v2.0.23 and the metadata key keeps the
  v2.0.4 floor. An upstream key with no OpenCode equivalent, such as `user-invocable`, is dropped and
  reported.

A stated `auto` or `both` replaces upstream posture and writes no hiding key. An original skill
states its invocation in its [declaration](../../curation/SCHEMA.md#original_skills) and takes the
same mapping as a curated skill; its SKILL.md may not author the hiding key. An OpenCode skill
keeps only `name`, `description`, and
`metadata`, with any hiding key merged into `metadata` (`OPENCODE_SKILL_KEYS` in
[`tools/lib/opencode-target.ts`](../../tools/lib/opencode-target.ts));
every other key, including `license` and `compatibility`, which the OpenCode 2 skill parser does not
read, is reported by the build rather than silently carried into a target that ignores it
([`adaptOpenCodeSkillDocument`](../../tools/lib/opencode-target.ts), called by
[`emitOpenCode`](../../tools/build.ts)).

**Commands and agents come only from `as:`.** An explicit `as: command` is the per-item escape hatch
for an item that needs `/name` and `$ARGUMENTS`; it emits `commands/<plugin>.<name>.md`, which keeps
only `description`. `as: agent` emits `agents/<plugin>.<name>.md` with only the native OpenCode 2
keys the emitter writes, `description` and `mode: subagent`. An agent never receives `name`:
OpenCode 2 sends any agent file with a non-native key, `name` included, through its OpenCode 1
compatibility migrator, and it drops an agent with an invalid native value, such as a `color` that
is not `#rrggbb`, without a warning. Every dropped key other than the forced `name` is reported
([`emitOpenCode`](../../tools/build.ts)). Invocation on a resolved command or agent does not alter
OpenCode output.

**Shape checks.** `validate` rejects three Bundle shapes OpenCode 2 would misread:

- a phantom skill: a `.md` file directly under `skills/`, or a `SKILL.md` anywhere below
  `skills/<id>/` other than that folder's own. OpenCode 2 scans skill roots with
  `{*.md,**/SKILL.md}` and registers every match as a skill
  (`packages/core/src/config/plugin/skill.ts:121` at `anomalyco/opencode@0fd7e28`);
- a skill whose folder is not an ID `<plugin>.<name>` of its own Module, or whose `SKILL.md`
  frontmatter `name` differs from that folder ID, which would break the `name` = ID rule above;
- an agent file whose frontmatter holds a key that is not native to OpenCode 2, or a `color` that is
  not `#rrggbb`.

### Codex

Every resolved item becomes one native Codex skill under `codex/<plugin>/skills/<name>/`, including
resolved commands and agents. The common assembly keeps their selected dependency files, while
Codex frontmatter is filtered to `name`, `description`, `license`, `allowed-tools`, and `metadata`;
all other keys are reported as drops. The description passes through whole; its length falls under
the shared [description limit](#description-length). No compatibility `commands/` or `agents/`
artifact directory is emitted and no custom-agent TOML is synthesized.

An ordinary Codex skill is implicitly eligible and explicitly addressable. `manual` writes
`agents/openai.yaml` with `policy.allow_implicit_invocation: false`, which keeps the skill out of
the catalog the model is offered while `$plugin:skill` still injects it (measured on Codex CLI
0.153.4, [record](../../experiments/harness-invocation/records/2026-10-09-codex-rendered-handoff.md));
`auto` and `both` write no disabling policy. Absent invocation uses the Codex target default. An
original skill states its invocation in its declaration and takes the same mapping; its directory
may not author `agents/openai.yaml`. The
policy file's `interface.short_description` is a menu label, not the trigger description. It fits
the Codex guideline of 64 characters and is cut from the rendered description as plain text. An
inline code span, found as the harness phrasing finds one
([`inlineCodeSpans`](../../tools/lib/rewrite.ts)), loses its backticks and keeps its content whole,
so `` `**/*.cs` `` and `` `__init__.py` `` read `**/*.cs` and `__init__.py`. Outside code, emphasis
loses its delimiters: `**x**`, `__x__`, `*x*`, and `_x_`, where a delimiter touches no letter or
digit outside it and no whitespace inside it, so `snake_case` and `a*b*c` stay as written. The cut
is then:

1. the whole description, when it fits;
2. else as many whole sentences as fit;
3. else the text before the last clause boundary (`,`, `;`, `:`, or `—`) outside any parentheses or
   brackets, which fits and leaves at least 25 characters once trailing function words are dropped;
4. else whole words, cut before a bracket the cut would leave open however few characters precede
   it.

Steps 3 and 4 drop trailing function words (`by`, `to`, `and`, `or`, `for`, `of`, `the`, `a`, `an`,
`with`, `in`, `on`, `from`, `through`, `when`, `that`, `which`, `into`, `as`, `at`, `via`) and
trailing punctuation, and end with an ellipsis, so a label never ends inside a word, on a word that
promises more, or inside an open bracket. A cut left empty, by a bracket that opens the description,
takes the generic label `Use <Display Name> for relevant Codex tasks.`, as does a description under
25 characters ([`createCodexSkillAgentManifest`](../../tools/lib/codex-plugin.ts)).

The same file's `interface.display_name`, and a Codex Plugin's `interface.displayName`, spell the
skill or plugin name word by word. A word takes the spelling its description writes it in, as a
whole word in any letter case, when that spelling has a capital past its first letter, so
`convert-to-cpm` reads `Convert To CPM` and `pr` reads `PR`; `dotnet` reads `.NET`; every other word
is title-cased ([`codexDisplayName`](../../tools/lib/codex-plugin.ts)). A word inside a dotted name
is not whole: `.NET`, `Akka.NET`, and `AGENTS.md` lend no spelling to `net`, `akka`, or `agents`,
while a sentence's closing period still ends a word.

Codex does not expose an implicit-only skill policy, so `auto` retains native explicit invocation
without being mislabeled model-only.

Each Codex Plugin has `.codex-plugin/plugin.json`, repository and source-specific distribution
metadata, and one entry in `.agents/plugins/marketplace.json`. The repository marketplace is the
native transport for Codex CLI and Codex in the ChatGPT desktop app. IDE Plugin loading and
`.codex/agents/*.toml` distribution are outside this output.

### Antigravity

Each `antigravity/<plugin>/` is a native Plugin with a root `plugin.json` using
`https://antigravity.google/schemas/v1/plugin.json`, distribution notices and licenses, skills, and
native agents. The manifest derives identity and metadata from the curation manifest and publisher;
its display name removes platform words forbidden by the strict schema. Preflight checks names,
HTTPS repository URLs, portable paths and case aliases, collisions, and nonempty descriptions
([`antigravity-plugin.ts`](../../tools/lib/antigravity-plugin.ts)). Native install and discovery
are described in
[Distribution and installation](distribution-and-installation.md#antigravity-native-distribution).

A skill is `skills/<name>/SKILL.md`. Its frontmatter keeps only `name`, `description`,
`disable-model-invocation`, `license`, `compatibility`, and `icon`, with dropped keys reported.
`manual` writes `disable-model-invocation: true`; `auto` and `both` omit it, and absent intent
preserves an upstream true value. The native skill remains explicitly invocable in each case.
A resolved command also becomes a skill, always with `disable-model-invocation: true`, and retains
its selected bundled files. A resolved agent is `agents/<name>.md`, with frontmatter `name`,
`description`, `mainAgent: false`, `subagent: true`, and `model: inherit`; other keys are reported
as drops. Invocation does not change the native agent shape. `harness_files` selects the
Antigravity variant for skill-shaped items before localization.

After localization, a skill body over 24,000 UTF-8 bytes is split at an eligible Markdown heading,
preferentially a level-one or level-two heading, with a link to `SKILL-CONTINUATION.md` in the same
folder. Anchors that cross the split are retargeted in both files, including duplicate-heading
slugs. The leading body including its link must fit the limit. Preflight fails before deletion if
no suitable boundary fits, if retargeting exceeds the limit, or if the continuation would collide
with a bundled or mapped file. This is a body limit, not a frontmatter or total-file limit.

### Description length

Every harness shares one limit: an emitted skill's `description` holds at most 1,024 characters.
The limit applies to the text each tree ships, not to the neutral source. Rendering a namespaced
fact adds its plugin prefix, by a different amount in each harness, with Codex's `$<plugin>:<name>`
the longest spelling, and OpenCode's path respelling can lengthen a sibling path. No emitter
shortens a description to fit, because a cut would give one harness different trigger text. The
build measures the rendered description of every skill each harness would emit, including the
commands and agents Codex emits as skills, and stops before any generated output is deleted;
`validate` reads every emitted `SKILL.md` under `plugins/`, `opencode/`, `codex/`, and
`antigravity/` again. Both
findings name the emitted path and the length. An overflow is a curation decision, made through the
item's `frontmatter:` override or its patch ([`curation/SCHEMA.md`](../../curation/SCHEMA.md)). The
checks are `collectDescriptionProblems` in [`buildAll`](../../tools/build.ts) and the description
check D in [`validateRepo`](../../tools/validate.ts), which share
[`descriptionLengthProblem`](../../tools/lib/skill-description.ts).

Below that limit, some harnesses still shorten the skill list on their own. Grok Build cuts each
description at about 400 characters, and Antigravity drops the longest descriptions first when its
budget is full. A curated description therefore puts when to use the skill, and what it is not for,
within the first 400 characters. Rarer triggers may follow. No check enforces this. The measurements
are in the [description length research](../research/skill-description-length.md).

## Finalization and handoff

References, harness phrasing, and OpenCode's sibling-item and item-root paths are localized only
after all four artifact trees exist, independently for each address space. Facts and phrasing are
rendered in Markdown; OpenCode path respelling also covers every other bundled text file of a skill
folder and rewrites a file only when its bytes change. That includes the source of an application a
skill bundles, such as the `harness` skill's .NET file-based app
([ADR-0009](../adr/0009-coordination-ships-in-its-own-module.md)): its `#:include` targets stay
inside its own skill folder, and its source never spells a sibling-skill climb or an item-root
`skills/<name>/` path, which respelling would rewrite.
Module manifests are then written over final OpenCode bytes. A file copied into a skill folder takes
the Git index mode of its committed Claude Plugin counterpart, or, for an item the Claude tree does
not ship, of its Codex copy and then of an original skill's own file, so an executable script keeps
`100755` after path respelling, and every other Bundle file is `100644`
([`claudeCounterpartPath`](../../tools/lib/opencode-target.ts)). A Windows checkout cannot see the
bit, so `validate` reads both sides from Git's index: a curated item's source from its submodule's
index, an original skill's from this repository's. A committed copy in any of the four trees of an
executable source that is recorded `100644` is an error naming the `git update-index --chmod=+x`
command that fixes it (check 1e in [`validateRepo`](../../tools/validate.ts)).
Compile-time `requiredModules` are derived only from the declared `depends_on` edges of items and
original skills that the OpenCode tree ships, to targets it ships
([`deriveModuleRequirements`](../../tools/lib/resolve.ts)), and recorded by
[`writeOpenCodeManifests`](../../tools/build.ts). The ledger is written last from the
resolved output. Guarded `optional_refs` add no mandatory Module; their prospective reference and
guard preflight runs before output deletion, as described in
[References and linking](references-and-linking.md#conditional-cross-module-facts).
The installer reads those emitted lists; it does not re-derive them. The separate
reference contract is
[References and linking](references-and-linking.md).

The [`npm run build` script](../../package.json#L32) subsequently compiles the installer runtime
to committed `dist/` JavaScript using
[`tsconfig.installer.json`](../../tsconfig.installer.json#L4-L18), then formats only that emitted
`dist/` JavaScript. Consumers never run the curation compiler or compile installer TypeScript.

## Current limits

- Per-harness body ownership is absent; one overlay or patch feeds all four emitters. The follow-up
  [Codex estate audit](../research/codex-generated-estate-audit.md) classified slash-shaped text and
  promoted actual skill pointers to namespaced authored facts in that common layer. Each emitter
  localizes those facts, so no Codex-only body-patch seam is currently justified. The harness
  phrasing table is emitter localization of a closed set of sentences, and `harness_files` selects
  whole assembled files per harness; neither edits a body per harness.
- A source command or agent still cannot be resolved as a skill through `as:`. Codex's emitter-level
  adaptation of already resolved commands and agents is supported and retains their closure.
  Non-empty `hooks.include` remains rejected.
- An item resolved `as: command` is a single file in Claude Code and OpenCode. Skill-relative paths
  in its body can cease to resolve from that command location; whether the command surface is worth
  that cost is the per-item `as:` decision. OpenCode has no place for such a command's bundled
  files: the build reports `bundled files not emitted` for them, while Codex and Antigravity, which emit the item
  as a skill, keep them. The path check that covers this case is described in
  [References and linking](references-and-linking.md#paths).
- On OpenCode, `manual` hides a skill from the model's list but cannot stop the skill tool from
  loading a registered ID that text names
  ([ADR-0005](../adr/0005-invocation-intent-in-the-manifest.md)).
- Invocation absence deliberately preserves upstream Claude posture, so upstream posture changes can
  flow into output. OpenCode renders an upstream `disable-model-invocation: true` through its native
  hiding key, while an upstream `user-invocable: false` has no OpenCode equivalent and is dropped and
  reported; Codex emits a skill with its target-default policy and does not translate upstream
  Claude flags. Antigravity preserves an upstream `disable-model-invocation: true`
  when intent is absent.
- OpenCode 2's TUI fuzzy ranking lists a namespaced `@<plugin>.<name>` below a bare third-party skill
  of the same `<name>`; typing the Module prefix selects this repository's artifact.
- OpenCode 2 loads `AGENTS.md` and never `CLAUDE.md`. A shipped instruction that writes or relies on
  `CLAUDE.md` does not reach OpenCode; that is a per-item curation question, not an emitter
  transformation.
- The scanner discovers command and agent files only directly under `commands/` and `agents/`;
  grouped subdirectories are missed, while a `commands/` or `agents/` directory nested under a skill
  can be double-counted as a standalone component ([`scanSubmodule`](../../tools/lib/scan.ts#L69-L106)).
- Overlay locks hash file content, not executable mode, so a mode-only upstream change does not force
  a re-bless ([`blobSha`](../../tools/lib/overlay.ts#L92-L97),
  [`stampFiles`](../../tools/lib/overlay.ts#L396-L405)).
- Patch application cannot touch a path at or beyond a symlink: `git apply` rejects those paths while
  emitted copies skip symlinks ([`gitApply`](../../tools/lib/overlay.ts#L162-L197),
  [`skipSymlinks`](../../tools/lib/assemble.ts)).
- Manifest `frontmatter:` overrides merge into the assembled document after body assembly, so an
  upstream rewrite does not make an old override drift on its own
  ([`normalizePrimary`](../../tools/lib/assemble.ts)). On an item with no `body:`, a stamp of the
  primary upstream document stops the build when it moves (`frontmatterDrift` in
  [`buildAll`](../../tools/build.ts)'s preflight). On an item with `body:`, only the overlay's or
  patch's stamp guards it, so an override on a body that does not cover `SKILL.md` stays
  unguarded. `npm run sync` reports every override whose upstream `SKILL.md` moved, except under an
  overlay that owns `SKILL.md`, whose shipped body did not move, and says which stamp, if any,
  stops the build ([`syncReport`](../../tools/sync.ts)).
- Ledger projection semantics and limits are owned by
  [References and linking](references-and-linking.md#ledger-semantics).
- A build report proves what was emitted or dropped. It does not prove that a harness will select a
  skill or that the skill's runtime instructions will be followed.
