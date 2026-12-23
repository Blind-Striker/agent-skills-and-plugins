---
record_id: opencode-installer-v0.26.0-2026-12-23
date: 2026-12-23
repo_head: 72e0f2069430309a7b1633a67f77333b64706cd2
kind: runtime-smoke
summary: Package 0.26.0 carries the schema-2 OpenCode 2 Bundles of Process 0.17.0, General 0.21.0, Akka 0.5.0, Aspire 0.8.0, and Coordination 0.4.0 with the unchanged installer. It passed Linux source, tar-mode, and isolated Plan/Apply/status checks in a build-only run and in a publication run. The public asset was downloaded without authentication and updated a 0.25.0 installation in a Linux container.
isolation_ok: true
source_ref: 72e0f2069430309a7b1633a67f77333b64706cd2
package_name: deniz-agent-skills-0.26.0.tgz
package_size: 1235708
package_sha256: 2d26f0ecfa3faa6a5b450af186aedeb1ce21a0215f0838342bc6c68172a61730
transport: public-release
release_tag: installer-v0.26.0
release_url: https://github.com/Blind-Striker/agent-skills-and-plugins/releases/tag/installer-v0.26.0
release_target: 72e0f2069430309a7b1633a67f77333b64706cd2
workflow_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51418545542
candidate_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51417712471
---

# OpenCode installer v0.26.0

## Scope

This is a new Package and Release. It does not replace the 0.25.0 asset. Its Bundles and Install state
stay schema 2, and it carries the same five Modules. Two of them changed:

- **General 0.20.0 -> 0.21.0:** six .NET test skills replace thirteen, and `msbuild`,
  `migrate-dotnet10-to-dotnet11`, and `process-api-net11` take new upstream texts (`#59`).
- **Process 0.16.0 -> 0.17.0:** `test-driven-development` covers existing code,
  `verification-before-completion` gains a safe undo step, and `ask-deniz` names the new test skills
  (`#59`).

Akka, Aspire, and Coordination are unchanged. Ten General skills leave: `filter-syntax`,
`platform-detection`, `mtp-hot-reload`, `test-anti-patterns`, `test-gap-analysis`,
`test-analysis-extensions`, `test-value-evidence`, `generate-testability-wrappers`,
`migrate-static-to-wrapper`, and `code-testing`. Three are new: `test-review`, `test-evidence`, and
`dotnet-testability`. `dist/` does not differ from the 0.25.0
source `9de2cd0f`, so this Release changes no installer behavior.

## Method

1. A build-only candidate run of the manual
   [`release-package`](../../../.github/workflows/release-package.yml) workflow ran with
   `source_ref=72e0f2069430309a7b1633a67f77333b64706cd2`, `release_tag=installer-v0.26.0`,
   `publish=false`, and `replace_existing=false`. It passed the full-history Gitleaks scan, the
   repository gate, two clean generation rounds, Package verification, and the isolated Plan, Apply, and
   status.
2. The candidate passed `npm run verify:package` on the Windows host. In a clean `node:24-bookworm`
   container it updated an all-Module 0.25.0 installation with `update` and `update --yes`. The preview
   wrote nothing. Apply took the installation from 131 to 124 skills, left no empty folder, and a second
   run printed "No changes." The installed skills matched the Package.
3. A draft Release targeting the source commit was created with the release notes. The publication run
   repeated step 1 with `publish=true` and uploaded the asset. The downloaded draft asset was
   byte-identical to the candidate and passed the Package verifier.
4. The draft was published as the latest Release. The tag `installer-v0.26.0` resolves to the source
   commit. The asset ID is `930003293`.
5. The public URL, downloaded without authentication, returned the same bytes. The update of step 2 was
   repeated with that file and gave the versions below, with no lock or recovery left.

## Modules

The digests are read from `opencode/<module>/manifest.json`.

| Module | Version | Module digest |
|---|---|---|
| `deniz-process` | `0.17.0` | `sha256:ea7ef3f7610b0fcc534cd0f46052e0f4017855091dbdc134452057cdc77223d2` |
| `deniz-dotnet-general` | `0.21.0` | `sha256:f4a7d359796b2ee95ee71158364b75ce155f4d86b55ac76b69afc262fa43cc76` |
| `deniz-dotnet-akka` | `0.5.0` | `sha256:b24bce29f66ff24f471eaa69872af49f54208f17b81bcc6187e95668b048473e` |
| `deniz-dotnet-aspire` | `0.8.0` | `sha256:a3e09c01f9d1eee122e62066d43b77b1c6828f4f6f56bcc6bfa7284d26cd9411` |
| `deniz-coordination` | `0.4.0` | `sha256:dc60f28cdb9ebbd998099ba9c74f1cc6dab40a2b304f796af66a5e3b7697ec05` |

## Source Snapshot Boundary

The README in the tarball is the release-source snapshot: a 0.26.0 preparation notice, the verified
0.25.0 recipe, and a link to the live repository recipe. The post-publication README, the
`tools/repository-docs.test.ts` pins, the workflow's `release_tag` default, and this record come in a
later commit and were not repacked into the asset.

The previous [0.25.0 record](2026-12-23-opencode-installer-v0.25.0.md) remains historical evidence. Its asset was not replaced.

## Proof Limits

- Installation and update ran on Linux only. No Windows or macOS host installed this asset.
- No model run, no TUI, and no real OpenCode profile was used.
- A fresh or updated all-Module installation does not prove an arbitrary-subset Selection, every remove
  scenario, or an upgrade from an earlier schema-1 Release, which is refused.
- Release assets remain mutable. The recorded digest detects a replacement but cannot prevent it.
