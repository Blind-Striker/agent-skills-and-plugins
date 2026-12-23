# Claude Code Tool Notes

Claude Code is the reference harness: skills speak its vocabulary
(`Agent` for a subagent dispatch, todos, `Skill`). These notes cover the
one place Claude Code can run a plan cheaper than the skills' default
shape. It is opt-in by your human partner and changes nothing the skills
require.

## Cheaper orchestration for subagent-driven development

The controller session is the most expensive seat in a
deniz-process:subagent-driven-development run: it reads every dispatch
result and every report, and it usually runs on the session's most
capable model. Claude Code supports nested subagents (three layers below
the main conversation by default; `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`
adjusts it), so the whole loop can run one layer down.

When your human partner asks for it — or has said the session model is
too expensive to spend on coordination — dispatch ONE orchestrator
subagent on a mid-tier model with the plan path and the instruction to
use deniz-process:subagent-driven-development end to end. The orchestrator
dispatches its own implementers and reviewers per that skill's Model
Selection; the workspace and ledger live on disk, so nothing is lost to
the extra layer. Its final message must carry the "Rulings I made" and
"Deferred minors" lists verbatim — those lists are how the decisions
reach your human partner, and you relay them, not summarize them.

Do this only for a whole plan. Nesting a single task's dispatch buys
nothing and adds a seat.

## In Grok Build

Grok Build loads these same files, but it has no `Skill` or `Agent` tool.
When your session is Grok Build, use its own tools instead:

- **Load a skill:** read its `SKILL.md` with `read_file`, at the absolute
  path in your skill list. A skill that is not in the list is started by
  your human partner: ask them to type its slash command.
- **Dispatch a subagent:** `spawn_subagent`. It starts with an empty
  context, so put everything it needs into `prompt`. It runs in the
  background unless you set `background` to false.
- **Continue a finished subagent:** a new `spawn_subagent` call with the
  old ID in `resume_from`.
- **Subagent model:** leave `model` out unless your human partner names one.
- **Todos:** `todo_write`.
- **Background command:** `run_terminal_command` with `block_until_ms: 0`.

A Grok subagent cannot dispatch its own subagents by default. The cheaper
orchestration above needs `[subagents] max_depth = 2` or more in your
human partner's Grok configuration.
