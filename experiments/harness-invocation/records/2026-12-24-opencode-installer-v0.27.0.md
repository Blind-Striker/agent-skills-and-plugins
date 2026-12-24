---
record_id: opencode-installer-v0.27.0-2026-12-24
date: 2026-12-24
repo_head: 9f39a7c0930128bd19ebfeb209aad81021d83867
kind: runtime-smoke
summary: Package 0.27.0 carries the schema-2 OpenCode 2 Bundles of Process 0.18.1, General 0.21.1, Akka 0.5.1, Aspire 0.8.1, and Coordination 0.4.1 with the unchanged installer. The candidate and the public asset are the same bytes, and each updated a 0.26.0 installation in a Linux container.
isolation_ok: true
source_ref: 9f39a7c0930128bd19ebfeb209aad81021d83867
package_name: deniz-agent-skills-0.27.0.tgz
package_size: 1238002
package_sha256: 19ef1afb2a63850ce13ecdd8e7cc3d9f085ed1052d9bffdd9b972d2db6509519
transport: public-release
release_tag: installer-v0.27.0
release_url: https://github.com/Blind-Striker/agent-skills-and-plugins/releases/tag/installer-v0.27.0
release_target: 9f39a7c0930128bd19ebfeb209aad81021d83867
workflow_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51511515905
candidate_run: https://github.com/Blind-Striker/agent-skills-and-plugins/actions/runs/51511042250
---

# OpenCode installer v0.27.0

It followed the [release steps](../../../docs/engineering/quality-gates.md#release-steps) without
deviation. The update took a 0.26.0 installation from 124 to 126 skills.

`gardener` and `ketchup` arrive in Process (`#63`). No skill leaves. All five Modules carry the
corrections of `#64`. `dist/` does not differ from the 0.26.0 source `72e0f206`.

| Module | Version | Module digest |
|---|---|---|
| `deniz-process` | `0.18.1` | `sha256:4821bfa553f6ebde4d586032c8692985b7ed36dc11481ebd238a0f47ace322d7` |
| `deniz-dotnet-general` | `0.21.1` | `sha256:3066aff2d7100cbfb4e108d4f815071e60b40e6b994d4f330d5505afe5d12825` |
| `deniz-dotnet-akka` | `0.5.1` | `sha256:34726ce0b20449b4b9cfbd0edb8bdc2a163541c2a969709600f3dfd71e891615` |
| `deniz-dotnet-aspire` | `0.8.1` | `sha256:3e323a64f9ac4d8f2263148cc181d5187b3bab7e91902e232474e309b895554e` |
| `deniz-coordination` | `0.4.1` | `sha256:e119c122323f851e93c9befbd56667be46120bc463778a03af3e5369d6d7dd58` |

## Proof limits

- Installation and update ran on Linux only. No Windows or macOS host installed this asset.
- No model run, no TUI, and no real OpenCode profile was used.
- An all-Module update does not prove a subset Selection or a remove.
- Release assets remain mutable. The recorded digest detects a replacement but cannot prevent it.
