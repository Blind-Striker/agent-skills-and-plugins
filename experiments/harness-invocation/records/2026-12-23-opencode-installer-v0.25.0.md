---
record_id: opencode-installer-v0.25.0-2026-12-23
date: 2026-12-23
repo_head: 9de2cd0f34a2b3afe15418f10fd21f9f7fbb10c6
kind: runtime-smoke
summary: Package 0.25.0 carries the schema-2 OpenCode 2 Bundles of Process 0.16.0, General 0.20.0, Akka 0.5.0, Aspire 0.8.0, and Coordination 0.4.0 with the unchanged installer. It passed Linux source, tar-mode, and isolated Plan/Apply/status checks in a build-only run and in a publication run. The public asset was downloaded without authentication and updated a 0.24.0 installation in a Linux container.
isolation_ok: true
source_ref: 9de2cd0f34a2b3afe15418f10fd21f9f7fbb10c6
package_name: deniz-agent-skills-0.25.0.tgz
package_size: 1274385
package_sha256: c9240fd4329833cc51c81f4791bdc4521b953f9cd9bfe9199026cad029836bbb
transport: public-release
release_tag: installer-v0.25.0
release_url: https://github.com/Blind-Striker/agent-skills-and-plugins/releases/tag/installer-v0.25.0
release_target: 9de2cd0f34a2b3afe15418f10fd21f9f7fbb10c6
workflow_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51375673970
candidate_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51374713150
---

# OpenCode installer v0.25.0

## Scope

This is a new Package and Release. It does not replace the 0.24.0 asset. Its Bundles and Install state
stay schema 2, and it carries the same five Modules. Two of them changed:

- **Process 0.15.13 -> 0.16.0:** `ask-deniz` becomes the short usage guide, and `wait-what` becomes
  model-reachable (`#56`); `ask-deniz` routes unsafe code (`#55`).
- **General 0.19.4 -> 0.20.0:** the new `csharp-unsafe-code`, and updates of `aot-trimming`,
  `dotnet-slopwatch`, `opentelemetry-net-instrumentation`, `blazing-fast-dotnet`, and the Roslyn
  generator agent (`#55`).

Akka, Aspire, and Coordination are unchanged. No skill leaves. `dist/` does not differ from the 0.24.0
source `f0f0b67e`, so this Release changes no installer behavior.

## Method

1. A build-only candidate run of the manual
   [`release-package`](../../../.github/workflows/release-package.yml) workflow ran with
   `source_ref=9de2cd0f34a2b3afe15418f10fd21f9f7fbb10c6`, `release_tag=installer-v0.25.0`,
   `publish=false`, and `replace_existing=false`. It passed the full-history Gitleaks scan, the
   repository gate, two clean generation rounds, Package verification, and the isolated Plan, Apply, and
   status.
2. The candidate passed `npm run verify:package` on the Windows host. In a clean `node:24-bookworm`
   container it updated an all-Module 0.24.0 installation with `update` and `update --yes`. The preview
   wrote nothing. Apply took the installation from 130 to 131 skills, left no empty folder, and a second
   run printed "No changes." The installed skills matched the Package.
3. A draft Release targeting the source commit was created with the release notes. The publication run
   repeated step 1 with `publish=true` and uploaded the asset. The downloaded draft asset was
   byte-identical to the candidate and passed the Package verifier.
4. The draft was published as the latest Release. The tag `installer-v0.25.0` resolves to the source
   commit. The asset ID is `928982815`.
5. The public URL, downloaded without authentication, returned the same bytes. The update of step 2 was
   repeated with that file and gave the versions below, with no lock or recovery left.

## Modules

The digests are read from `opencode/<module>/manifest.json`.

| Module | Version | Module digest |
|---|---|---|
| `deniz-process` | `0.16.0` | `sha256:877b4af71f313818d77e46ce4bb130529d3a3a56f22fec9ab9025cc17e2f61d0` |
| `deniz-dotnet-general` | `0.20.0` | `sha256:c8c13739f3eb0e737e57abab4f1434a6e0d1c0b668033881e9af38116f929304` |
| `deniz-dotnet-akka` | `0.5.0` | `sha256:b24bce29f66ff24f471eaa69872af49f54208f17b81bcc6187e95668b048473e` |
| `deniz-dotnet-aspire` | `0.8.0` | `sha256:a3e09c01f9d1eee122e62066d43b77b1c6828f4f6f56bcc6bfa7284d26cd9411` |
| `deniz-coordination` | `0.4.0` | `sha256:dc60f28cdb9ebbd998099ba9c74f1cc6dab40a2b304f796af66a5e3b7697ec05` |

## Source Snapshot Boundary

The README in the tarball is the release-source snapshot: a 0.25.0 preparation notice, the verified
0.24.0 recipe, and a link to the live repository recipe. The post-publication README, the
`tools/repository-docs.test.ts` pins, the workflow's `release_tag` default, and this record come in a
later commit and were not repacked into the asset.

The previous [0.24.0 record](2026-12-23-opencode-installer-v0.24.0.md) remains historical evidence. Its asset was not replaced.

## Proof Limits

- Installation and update ran on Linux only. No Windows or macOS host installed this asset.
- No model run, no TUI, and no real OpenCode profile was used.
- A fresh or updated all-Module installation does not prove an arbitrary-subset Selection, every remove
  scenario, or an upgrade from an earlier schema-1 Release, which is refused.
- Release assets remain mutable. The recorded digest detects a replacement but cannot prevent it.
