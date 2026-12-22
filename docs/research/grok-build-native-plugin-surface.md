# Grok Build native plugin surface

Date: 2026-12-22

This note records how the Grok Build CLI loads this repository's Claude Code Plugins, and why no
`grok/` output tree was built. It is dated evidence, not current policy. Current install and
isolation instructions live in
[Distribution and installation](../architecture/distribution-and-installation.md#grok-build-distribution).

## Evidence boundary

- Versions: `@xai-official/grok` 1.0.112 and 1.0.116 in a Linux container, each with a scratch `HOME`
  and `GROK_HOME`. Both gave the same results unless a line says otherwise.
- No model was called. The CLI was pointed at a local stub endpoint with a dummy key, in a container
  without network, and the stub saved each request. Claims about what the model sees come from those
  requests.
- Only the GitHub installation test used the network, on 1.0.112.
- Not measured: Windows and macOS, a signed-in account, what a model does with the skills, whether the
  scripts in the skills run, and Grok's shared background service (its "daemon route").

## Installation and discovery

- Grok reads `.claude-plugin/marketplace.json`, so the Claude output installs unchanged, from a local
  checkout or from GitHub without credentials. A tag can be pinned with
  `<owner>/<repo>@<tag>#plugins/<module>`.
- Installed files are byte-identical to `plugins/`.
- All five Modules give 134 skills with bare names and no collisions: Process 45, General 69,
  Aspire 10, Akka 5, Coordination 5.
- The 34 manual-only skills are absent from the model's list and the other 100 are listed. The
  manual-only skills that were tried work as `/<skill>` and `/<plugin>:<skill>`. Skills with
  `user-invocable: false` are refused as slash commands, as intended.
- Both agents appear as `subagent_type` values of `spawn_subagent`.

## Description limit

Grok cuts each skill description at about 400 characters and ends it with "…". 38 of the 100 listed
skills are cut: General 29, Aspire 7, Coordination 1 (`delegating-to-worker-models`), and Process 1
(`asd-ste100`). The lost part often holds the "DO NOT USE FOR" clause.

No setting for this limit was found. Grok's configuration reference lists only `skills.paths` and
`skills.disabled` for skills, and no skill-related environment variable or feature key in the binary
names a length or a budget. Such a key could exist under another name or as a remote setting.

No limit on the whole list was found: it stayed the same for context windows from 32,000 to
1,000,000 tokens, and 500 extra synthetic skills were all listed.

## Tool vocabulary

Grok has no `Skill` and no `Agent` tool. It lists each skill with the absolute path of its `SKILL.md`,
and it dispatches with `spawn_subagent`. The Claude output names the "Skill tool" in nine Process
skills, and `Agent`, `SendMessage`, `ListAgents`, `EnterWorktree` or `run_in_background` in a few
lines. The effect on a model is not measured.

## Claude profiles

Grok also loads plugins that Claude Code installed in `~/.claude`, whatever Grok's own plugin list
says. It ignores `CLAUDE_CONFIG_DIR`, so it does not see a profile in another folder. When the same
plugin exists in both places, one copy loads, and by default it is the Claude copy.

A synthetic Claude profile was used to find out how to keep that profile out of Grok. It held one
plugin (skill, command, agent, hooks, MCP server), plus the same kinds of item at user level.

| Item in `~/.claude` | Defaults | Five `[compat.claude]` cells `false` | Cells `false` and `[claude_compat] imported = true` |
| --- | --- | --- | --- |
| Plugin skill, command, and agent | loaded | **loaded** | not loaded |
| Plugin hooks and MCP server | ran | **ran** | did not run |
| User skills and commands, `rules/`, `CLAUDE.md` | loaded | not loaded | not loaded |
| User hooks and MCP servers | ran | did not run | did not run |
| User agents in `~/.claude/agents/` | loaded | **loaded** | **loaded** |

- `imported = true` alone stops the plugins, user hooks, and user MCP servers, but not the user
  skills, commands, rules, or `CLAUDE.md`. Both settings are needed.
- With the cells on `false`, `grok inspect` marks the plugin's skills `[disabled]`, but the session
  still sends them to the model. Do not use `inspect` alone as proof of isolation.
- With both settings, Grok's own installation gives the same 134 skills and two agents, and its own
  copy wins over a Claude copy of the same plugin.
- Grok's guide documents the `imported` key in its permissions chapter and the effect on
  `enabledPlugins` in its skills chapter. `/import-claude` normally sets it. The guide also says that
  it stops project `.mcp.json` files from loading and that `deny` and `ask` permission rules in
  `.claude` settings files stay active. Neither was measured.
- No general setting for `~/.claude/agents/` was found. `[subagents.toggle]` works per name.

## Updates

Measured with a local Git repository as the marketplace. New commits were published between sessions.

| Session | Updates installed plugins |
| --- | --- |
| `grok -p` | no |
| `grok agent stdio` (ACP), closed after 2 or 20 seconds | no |
| Interactive `grok`, marketplace cache 2 minutes old | no |
| Interactive `grok`, marketplace cache 20 minutes old or older | yes, at session start |
| `grok plugin update` | yes |

- An interactive session killed with `SIGKILL` during the update never left a mixed plugin in about
  50 timed attempts. Each installed plugin was wholly old or wholly new. Some kills left a hidden
  staging folder.
- A `SIGKILL` while Grok refreshed its marketplace cache left that cache half checked out. After
  that, three normal interactive sessions did not pick up newer commits, and Grok reported nothing.
  `grok plugin update` repaired it.
- `SIGHUP`, which a closed terminal sends, did not cause the stuck cache.

## T3 Code

The "Grok Build" provider of T3 Code 0.1.16 and 0.1.17 does not run the Grok CLI. T3's own guide says
that it uses the bundled Cursor SDK, that it loads plugins from `~/.cursor/plugins`, and that the
earlier ACP integration with the CLI is retired. Plugins installed with `grok plugin install`
therefore do not reach T3's Grok Build threads by that route. Whether the Cursor SDK can load this
repository's output is not measured.

## Why there is no `grok/` tree

An own tree would not remove a measured defect. The description limit applies to any plugin, and a
same-named plugin from `~/.claude` would still win by default. The tool-name gap is covered by a short
Grok section in the two Claude host-note files.
