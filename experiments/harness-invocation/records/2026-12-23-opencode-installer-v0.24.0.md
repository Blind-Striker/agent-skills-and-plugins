---
record_id: opencode-installer-v0.24.0-2026-12-23
date: 2026-12-23
repo_head: f0f0b67e10cd2f260ef63fcd9e57b154647af14f
kind: runtime-smoke
summary: Package 0.24.0 carries the schema-2 OpenCode 2 Bundles of Process 0.15.13, General 0.19.4, Akka 0.5.0, Aspire 0.8.0, and Coordination 0.4.0 with the unchanged installer. It passed Linux source, tar-mode, and isolated Plan/Apply/status checks in a build-only run and in a publication run. The public asset was downloaded without authentication and updated a 0.23.0 installation in a Linux container, which removed the four skills that left Coordination.
isolation_ok: true
source_ref: f0f0b67e10cd2f260ef63fcd9e57b154647af14f
package_name: deniz-agent-skills-0.24.0.tgz
package_size: 1225889
package_sha256: db7eef73948a2c8a8e5cac551d3c3f4481f544ab52be207b0dd8c8d39b9dd188
transport: public-release
release_tag: installer-v0.24.0
release_url: https://github.com/Blind-Striker/agent-skills-and-plugins/releases/tag/installer-v0.24.0
release_target: f0f0b67e10cd2f260ef63fcd9e57b154647af14f
workflow_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51342319331
candidate_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51341714994
---

# OpenCode installer v0.24.0

## Scope

This is a new Package and Release. It does not replace the 0.23.0 asset. Its Bundles and Install state
stay schema 2, and it carries the same five Modules. Four of them changed:

- **Coordination 0.3.6 -> 0.4.0:** the one-page `coordinator` replaces the Module's other skills (`#51`).
  In OpenCode, `delegating-to-worker-models`, `model-profiles`, `t3-delegation`, and `verified-waves`
  leave. The Module no longer requires Process.
- **Process 0.15.9 -> 0.15.13:** sentences that made agents add unasked work are gone (`#48`), the
  superpowers, mattpocock, ponytail, and asd-ste100 updates (`#49`), the curator's seven answers (`#50`),
  and one coordination row in `ask-deniz` (`#51`).
- **Aspire 0.7.3 -> 0.8.0:** aspire-skills v0.0.6 with corrections for Aspire 17.0 (`#52`).
- **General 0.19.3 -> 0.19.4:** the trigger of `dotnet-walls` (`#51`).

Akka is unchanged. `dist/` does not differ from the 0.23.0 source `0c9079a7`, so this Release changes no
installer behavior.

## Method

1. A build-only candidate run of the manual
   [`release-package`](../../../.github/workflows/release-package.yml) workflow ran with
   `source_ref=f0f0b67e10cd2f260ef63fcd9e57b154647af14f`, `release_tag=installer-v0.24.0`,
   `publish=false`, and `replace_existing=false`. It passed the full-history Gitleaks scan, the
   repository gate, two clean generation rounds, Package verification, and the isolated Plan, Apply, and
   status.
2. The candidate passed `npm run verify:package` on the Windows host. In a clean `node:24-bookworm`
   container it updated an all-Module 0.23.0 installation with `update` and `update --yes`. The preview
   wrote nothing. Apply took the installation from 134 to 130 skills, left no empty folder, and a second
   run printed "No changes." The installed skills matched the Package.
3. A draft Release targeting the source commit was created with the release notes. The publication run
   repeated step 1 with `publish=true` and uploaded the asset. The downloaded draft asset was
   byte-identical to the candidate and passed the Package verifier.
4. The draft was published as the latest Release. The tag `installer-v0.24.0` resolves to the source
   commit. The asset ID is `928171186`.
5. The public URL, downloaded without authentication, returned the same bytes. The update of step 2 was
   repeated with that file and gave the versions below, with no lock or recovery left.

## Modules

The digests are read from `opencode/<module>/manifest.json`.

| Module | Version | Module digest |
|---|---|---|
| `deniz-process` | `0.15.13` | `sha256:a1af5521f9a12e37d1ebcad56da7e8d8dd4b9873521ce2422ac775085d42b18d` |
| `deniz-dotnet-general` | `0.19.4` | `sha256:7036e16688261e32818f311d579670184a6c995c77e40cc7b70f6bc07231ba4d` |
| `deniz-dotnet-akka` | `0.5.0` | `sha256:b24bce29f66ff24f471eaa69872af49f54208f17b81bcc6187e95668b048473e` |
| `deniz-dotnet-aspire` | `0.8.0` | `sha256:a3e09c01f9d1eee122e62066d43b77b1c6828f4f6f56bcc6bfa7284d26cd9411` |
| `deniz-coordination` | `0.4.0` | `sha256:dc60f28cdb9ebbd998099ba9c74f1cc6dab40a2b304f796af66a5e3b7697ec05` |

## Source Snapshot Boundary

The README in the tarball is the release-source snapshot: a 0.24.0 preparation notice, the verified
0.23.0 recipe, and a link to the live repository recipe. The post-publication README, the
`tools/repository-docs.test.ts` pins, the workflow's `release_tag` default, and this record come in a
later commit and were not repacked into the asset.

The previous [0.23.0 record](2026-12-22-opencode-installer-v0.23.0.md) remains historical evidence. Its asset was not replaced.

## Proof Limits

- Installation and update ran on Linux only. No Windows or macOS host installed this asset.
- No model run, no TUI, and no real OpenCode profile was used.
- Whether a plugin update in Claude Code, Codex, Antigravity, or Grok Build removes the skills that left
  was not measured.
- A fresh or updated all-Module installation does not prove an arbitrary-subset Selection, every remove
  scenario, or an upgrade from an earlier schema-1 Release, which is refused.
- Release assets remain mutable. The recorded digest detects a replacement but cannot prevent it.
