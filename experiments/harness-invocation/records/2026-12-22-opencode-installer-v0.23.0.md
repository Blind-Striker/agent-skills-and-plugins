---
record_id: opencode-installer-v0.23.0-2026-12-22
date: 2026-12-22
repo_head: 0c9079a7ed98b3b0ce660f0eea1c2faa9433b26e
kind: runtime-smoke
summary: Package 0.23.0 carries the schema-2 OpenCode 2 Bundles of Process 0.15.9, General 0.19.3, Akka 0.5.0, Aspire 0.7.3, and Coordination 0.3.6 with the unchanged installer. It passed Linux source, tar-mode, and isolated Plan/Apply/status checks in a build-only run and in a publication run. The public asset was downloaded without authentication and updated a 0.22.0 installation in a Linux container.
isolation_ok: true
source_ref: 0c9079a7ed98b3b0ce660f0eea1c2faa9433b26e
package_name: deniz-agent-skills-0.23.0.tgz
package_size: 1219376
package_sha256: 8af69e2e23d5b8ba5682cf4ca11029b4f5f1743a8ec48f6c27099293cf646c86
transport: public-release
release_tag: installer-v0.23.0
release_url: https://github.com/Blind-Striker/agent-skills-and-plugins/releases/tag/installer-v0.23.0
release_target: 0c9079a7ed98b3b0ce660f0eea1c2faa9433b26e
workflow_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51087920007
candidate_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51087080066
---

# OpenCode installer v0.23.0

## Scope

This is a new Package and Release. It does not replace the 0.22.0 asset. Its Bundles and Install state
stay schema 2, and it carries the same five Modules. Four of them changed:

- **Process 0.15.6 -> 0.15.9:** the proof rule of `test-driven-development` (`#41`) and a shorter
  `asd-ste100` description (`#44`).
- **Coordination 0.3.3 -> 0.3.6:** the same proof rule in `delegating-to-worker-models` (`#41`) and its
  shorter description (`#44`).
- **General 0.19.1 -> 0.19.3:** the disposable CLI home rule in `writing-tunit-tests` and `dotnet-walls`
  (`#43`, `#44`) and shorter descriptions (`#44`).
- **Aspire 0.7.2 -> 0.7.3:** shorter descriptions, with `aspire` as the entry point (`#44`).

The Grok Build notes of `#42` ship only in the Claude Plugins; that change moved only version numbers in
the OpenCode Bundles. Akka is unchanged. `dist/` does not differ from the 0.22.0 source `3cf6f80`, so
this Release changes no installer behavior.

## Method

1. Before the merge, the same file tree was built and packed in a clean Linux container. That rehearsal
   Package updated a 0.22.0 installation, and an installation with the unreleased General 0.19.2, with
   `install --module` for all five Modules and `--yes`. The preview wrote nothing, a second run printed
   "No changes." for each Module, and all 134 installed skills matched the source.
2. A build-only candidate run of the manual
   [`release-package`](../../../.github/workflows/release-package.yml) workflow ran with
   `source_ref=0c9079a7ed98b3b0ce660f0eea1c2faa9433b26e`, `release_tag=installer-v0.23.0`,
   `publish=false`, and `replace_existing=false`. It passed the full-history Gitleaks scan, the
   repository gate, two clean generation rounds, Package verification, and the isolated Plan, Apply, and
   status.
3. The candidate was byte-identical to the rehearsal Package and passed `npm run verify:package` on the
   Windows host.
4. A draft Release targeting the source commit was created with the release notes. The publication run
   repeated step 2 with `publish=true` and uploaded the asset. The downloaded draft asset was
   byte-identical to the candidate and passed the Package verifier.
5. The draft was published as the latest Release. The tag `installer-v0.23.0` resolves to the source
   commit. The asset ID is `922217744`.
6. The public URL, downloaded without authentication, returned the same bytes. In a Linux container the
   downloaded file updated a 0.22.0 installation to the versions below, with no lock or recovery left.

## Modules

The digests are read from `opencode/<module>/manifest.json`.

| Module | Version | Module digest |
|---|---|---|
| `deniz-process` | `0.15.9` | `sha256:8631677948a9d139e765a227390b01e1485da3df082c58cc2aee195bda4b30f7` |
| `deniz-dotnet-general` | `0.19.3` | `sha256:d4de55d4642c7a2ae64c36965a6711397c3b374db4f367854afc9eb4d58cc593` |
| `deniz-dotnet-akka` | `0.5.0` | `sha256:b24bce29f66ff24f471eaa69872af49f54208f17b81bcc6187e95668b048473e` |
| `deniz-dotnet-aspire` | `0.7.3` | `sha256:31da9e88fbb9154a49df59815ba06515aacb4ceee18d989528bea6c863f45e62` |
| `deniz-coordination` | `0.3.6` | `sha256:96b1a93d33691b1e985b1b8a21eec09ab5ff5813f77c6f0288b53104becd0c20` |

## Source Snapshot Boundary

The README in the tarball is the release-source snapshot: a 0.23.0 preparation notice, the verified
0.22.0 recipe, and a link to the live repository recipe. The post-publication README, the
`tools/repository-docs.test.ts` pins, the workflow's `release_tag` default, and this record come in a
later commit and were not repacked into the asset.

The previous [0.22.0 record](2026-11-23-opencode-installer-v0.22.0.md) remains historical evidence. Its asset was not replaced.

## Proof Limits

- Installation and update ran on Linux only. No Windows or macOS host installed this asset.
- On the source commit's pull request, both macOS `dispatch` jobs never started, because GitHub had no
  free runner. The dispatch harness did not change since `e261e778`, where all six `dispatch` jobs passed.
- No model run, no TUI, and no real OpenCode profile was used.
- A fresh or updated all-Module installation does not prove an arbitrary-subset Selection, every remove
  scenario, or an upgrade from an earlier schema-1 Release, which is refused.
- Release assets remain mutable. The recorded digest detects a replacement but cannot prevent it.
