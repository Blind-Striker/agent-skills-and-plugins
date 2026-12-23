# ADR-0010: An item can be emitted for some harnesses only

Date: 2026-12-23
Status: Accepted

## Context

Before per-harness selection, every non-excluded item shipped to every harness. `exclude` acts on every harness at once.
`harness_files` swaps whole files per harness, but `SKILL.md` cannot be one of its paths, and a
mapping that is `null` for every harness is rejected. Before this decision, no manifest field could
express "this skill does not belong in this harness".
[ADR-0007](0007-control-beats-fidelity.md) requires that an item's fate be decided for all
trees at once, and [ADR-0006](0006-output-is-a-transformation.md) resolves each axis per harness.
"Absent from this tree" is one of those per-harness outcomes that needed an explicit declaration.

The need came from two skills that `deniz-coordination` has since dropped
([ADR-0009](0009-coordination-ships-in-its-own-module.md)): each supplied what one harness already had
natively. The need is not specific to them: any skill that supplies what one harness has natively meets
the same problem.

## Decision

An item, or an original-skill declaration, can carry an optional allowlist
`harnesses: [<harness>, ...]`. When the key is absent, the item ships to all four harnesses, so
existing manifests retain their all-harness intent. When the key is present, an unlisted harness
gets nothing from the item: no skill, command or agent, no marketplace or Bundle entry, and no
ledger or inventory row for that tree. Absence is decided in the emitted trees, because Claude Code
and Codex read their Plugin trees from the marketplace without the installer.

The key states a decision for all four trees, as ADR-0007 requires. It is never a "not yet
ported" marker. Like `exclude`, it carries its reason beside it. A list of all four is an error:
"everywhere" has one spelling, the absent key, so narrowing an item always shows in a diff as an
added key, never as an edited list.

Each tree must prove the result is whole. The rules extend ones that exist today:

- **Manifest.** The list is non-empty, contains no duplicates, and names only known harnesses.
  `harness_files` names each harness and maps every unlisted harness to `null`.
- **Reachability is checked where a fact ships.** The linker already asks whether a fact's target
  has the required audience surface in every tree that ships the fact: all emitting trees for a file
  every tree ships, and only its own harness for a `harness_files` source
  ([References and linking](../architecture/references-and-linking.md#depends_on-and-audience-reachability)).
  An item that a tree does not emit has no surface in that tree. So a fact may name a narrowed item
  only from files that ship exactly in trees that emit it. The usual way is a `harness_files`
  source for those harnesses. `depends_on` stays one list per item,
  and the two-way agreement with the facts stays exact. The target is listed because some tree
  ships the fact; reachability is checked only in those trees.
- **Links, paths and guarded facts.** The same per-tree reading applies to Markdown links, path
  claims and `optional_refs`. In a tree that lacks the target, a reference to it is an error that
  names the allowlist.
- **Module requirements.** The OpenCode Bundle derives `requiredModules` from declared
  `depends_on` edges of items and targets that its tree ships.
- **Empty Modules.** A Module that emits nothing for a harness is an error, not an empty Plugin or
  Bundle.
- **Names.** Bare output names stay unique across the whole repository, whatever the allowlist.
  The linker and `depends_on` keep one identity per name.

Rejected:

- Installer-side filtering at Selection time. Claude Code and Codex install their Plugins from the
  marketplace without this installer, so the skill would still reach those trees.
- A denylist (`not_harnesses:`). A new harness would silently receive every item. An allowlist makes
  the author say which harnesses an item is meant for.
- Allowing `SKILL.md` in `harness_files` with `null`. A file-swap mechanism would then decide whether
  an item exists, and the emitters, marketplaces and ledger would each have to infer absence from a
  missing file.
- `depends_on` per harness. The per-file reading above already says which trees need a target, so a
  second, per-harness list could only drift from it.
- A per-harness Module split, such as Claude-only and OpenCode-only versions of a Module. That
  doubles the Package, Release and Selection surface for a difference of one or two skills.
- Writing "not for Claude Code" in the skill body. The skill would still load and still use
  description budget in the harness that should not have it.

## Consequences

- One Module version can now emit different contents per harness. The Package and Release stay as
  they are, but generated-tree review must read each tree on its own, not one tree as the pattern
  for the others.
- Trigger and description probes become per tree. A description tuned in one tree no longer proves
  the others.
- No item uses the key today. The reversal trigger below is therefore met, and removing the key is its
  own change.
- Records under `experiments/` and notes under `docs/research/` are dated evidence. They keep the
  old paths and names, and nobody "fixes" them.
- Work owned by this ADR:
  - the manifest loader and `curation/SCHEMA.md`;
  - the four emitters, the marketplaces and the OpenCode Bundle manifest;
  - the ledger and inventory, and `requiredModules` derivation;
  - the `validate` and linker rules above.

  Tests come first. `docs/architecture/transformation-and-emission.md` and
  `references-and-linking.md` change in the same commit.
- Changing an item's list later, for example when OpenCode or Codex gains a native workflow tool, is
  a manifest edit with its reason, not a new decision.
- Reversal trigger: if no item keeps using the allowlist beyond a migration, remove the key and go
  back to one surface per Module.
