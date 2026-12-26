---
record_id: opencode-installer-v0.29.0-2026-12-26
date: 2026-12-26
repo_head: 99ef4fe2070130e63830a0f8a98ec91917dbbe96
kind: runtime-smoke
summary: Package 0.29.0 carries the schema-2 OpenCode 2 Bundles of Process 0.20.0, General 0.21.2, Akka 0.5.1, Aspire 0.8.2, and Coordination 0.4.2 with the unchanged installer. The candidate and the public asset are the same bytes, and each updated a 0.28.0 installation in a Linux container.
isolation_ok: true
source_ref: 99ef4fe2070130e63830a0f8a98ec91917dbbe96
package_name: deniz-agent-skills-0.29.0.tgz
package_size: 1239818
package_sha256: c22f70c739af31d832110196112beffadf66e02ae5aa81708166a2bead142e72
transport: public-release
release_tag: installer-v0.29.0
release_url: https://github.com/Blind-Striker/agent-skills-and-plugins/releases/tag/installer-v0.29.0
release_target: 99ef4fe2070130e63830a0f8a98ec91917dbbe96
workflow_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51977774494
candidate_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51977228359
---

# OpenCode installer v0.29.0

It followed the [release steps](../../../docs/engineering/quality-gates.md#release-steps) with one
deviation: the version number was merged together with a repository change (`#74`). The update took a
0.28.0 installation from 126 to 127 skills.

`mulch` arrives in Process, and `writing-plans` gets the section "Your Decisions" (`#73`). Coordination
gets a rule on waiting (`#74`). No skill leaves. `dist/` does not differ from the 0.28.0 source
`0acea4b9`.

| Module | Version | Module digest |
|---|---|---|
| `deniz-process` | `0.20.0` | `sha256:227297447c3a4f83f26c0bf4ec2c3dd1fd23967af2a590a46e3de218f99042d2` |
| `deniz-dotnet-general` | `0.21.2` | `sha256:4f4b757c183804c7dc62232a0dc79c8ea5b405aa9a44e77ca84a7cef19ff7ed4` |
| `deniz-dotnet-akka` | `0.5.1` | `sha256:34726ce0b20449b4b9cfbd0edb8bdc2a163541c2a969709600f3dfd71e891615` |
| `deniz-dotnet-aspire` | `0.8.2` | `sha256:ef5673eb25eff395a4567612af9aaf51469deb8a14da9f11bc9ed9a7004093d6` |
| `deniz-coordination` | `0.4.2` | `sha256:5ccb4a69b00b2b87f4e06a71bfe45308c720b454a720527cbc0a314ad3383fb4` |

## Proof limits

- Installation and update ran on Linux only. No Windows or macOS host installed this asset.
- No model run, no TUI, and no real OpenCode profile was used.
- An all-Module update does not prove a subset Selection or a remove.
- Release assets remain mutable. The recorded digest detects a replacement but cannot prevent it.
