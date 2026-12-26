---
record_id: opencode-installer-v0.28.0-2026-12-26
date: 2026-12-26
repo_head: 0acea4b9e83726bc753f84101bada2eb68dfea4e
kind: runtime-smoke
summary: Package 0.28.0 carries the schema-2 OpenCode 2 Bundles of Process 0.19.0, General 0.21.2, Akka 0.5.1, Aspire 0.8.2, and Coordination 0.4.1 with the unchanged installer. The candidate and the public asset are the same bytes, and each updated a 0.27.0 installation in a Linux container.
isolation_ok: true
source_ref: 0acea4b9e83726bc753f84101bada2eb68dfea4e
package_name: deniz-agent-skills-0.28.0.tgz
package_size: 1237994
package_sha256: c52e948fe72f21b486a7761ede32eedad9e53e18bf182e11577d4fa895f5c768
transport: public-release
release_tag: installer-v0.28.0
release_url: https://github.com/Blind-Striker/agent-skills-and-plugins/releases/tag/installer-v0.28.0
release_target: 0acea4b9e83726bc753f84101bada2eb68dfea4e
workflow_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51968695736
candidate_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51967221143
---

# OpenCode installer v0.28.0

It followed the [release steps](../../../docs/engineering/quality-gates.md#release-steps) with one
deviation: the version number was merged together with the skill change (`#71`). The update kept all 126
skills; none arrived and none left.

General and Aspire carry five shorter descriptions (`#71`). Process lets the agent start `gardener`
(`#69`). `dist/` does not differ from the 0.27.0 source `9f39a7c0`.

| Module | Version | Module digest |
|---|---|---|
| `deniz-process` | `0.19.0` | `sha256:cf95c99a35255183af43da95a989edb1b4279c47259033971ded21cd24e2f866` |
| `deniz-dotnet-general` | `0.21.2` | `sha256:4f4b757c183804c7dc62232a0dc79c8ea5b405aa9a44e77ca84a7cef19ff7ed4` |
| `deniz-dotnet-akka` | `0.5.1` | `sha256:34726ce0b20449b4b9cfbd0edb8bdc2a163541c2a969709600f3dfd71e891615` |
| `deniz-dotnet-aspire` | `0.8.2` | `sha256:ef5673eb25eff395a4567612af9aaf51469deb8a14da9f11bc9ed9a7004093d6` |
| `deniz-coordination` | `0.4.1` | `sha256:e119c122323f851e93c9befbd56667be46120bc463778a03af3e5369d6d7dd58` |

## Proof limits

- Installation and update ran on Linux only. No Windows or macOS host installed this asset.
- No model run, no TUI, and no real OpenCode profile was used.
- An all-Module update does not prove a subset Selection or a remove.
- Release assets remain mutable. The recorded digest detects a replacement but cannot prevent it.
