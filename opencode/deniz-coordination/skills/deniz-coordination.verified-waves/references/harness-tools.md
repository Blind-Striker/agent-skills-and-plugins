Read with this skill's `SKILL.md`; this file is part of its instructions.

## Starting a child

Call `subagent` with these inputs:

- `agent`: the agent the user's configuration or instructions name for delegated work, such as a
  routing agent that maps to a model; with none named, `general`. A gate, a writer, and a
  `reproduce` skeptic need an agent that allows edit and shell. A read, critic, or other skeptic
  item may go to an agent that cannot write: it returns its REPORT, and you write its results file
  from that report. The read-only rule lives in the brief.
- `description`: 3–5 words that start with the item id.
- `prompt`: the brief.
- `model`: when the agent belongs to a routing skill the user installed, that skill's rules set
  `model` and any tier; otherwise leave it unset unless the user asks for one. This skill never
  picks a model.
- `sessionID`: set it only to continue a child of this session.

A `general` child cannot ask the user. A child that lacks information returns BLOCKED.

Record each child's `sessionID` as its handle in the ledger.

## Running a wave

OpenCode has no concurrency cap, so hold to the ceiling yourself: launch at most as many children
as the ceiling. Then do work that does not overlap theirs, or say what you launched and end the
turn. When one completes, record it and launch the next PENDING item in that same turn: a
completion is not a check-in, so never ask the user whether to go on. Never sleep, poll, or ask a
child for its status.

Depth is `experimental.subagent_depth`. Before OpenCode 2.6 the default is 1, so a child cannot start
children. From 2.6 it is 2 and a `general` child can: say in the brief's SCOPE that it starts none.

## Completion

Completion is a `<background-result kind="subagent" sessionID state description>` message that holds
the child's whole final text. The state `running` is not a completion: work the child started is
still running, so keep the item RUNNING, keep the message's text, and wait for the next message,
which holds only what the child says later. If the only work listed is a shell that never ends by
itself (a server, a watcher), treat this message as the completion. The state `error` is FAILED,
and so is a `completed` message whose text is "Subagent completed without a text response." or holds
no `REPORT` block, unless an earlier `running` message from this child held it. The state `cancelled` means the user stopped the child: it is FAILED with the
reason "stopped by the user" and is not retried unless the user asks.

## Questions

The `question` tool returns when the user answers, and also when the user dismisses it. A
dismissal, or a missing answer, is not approval. For an action `SKILL.md` reserves, do not take
it, do not treat dismissal as yes, and do not ask again; finish the other work and list it as
open in the final report.

## Commands the sandbox refuses

OpenCode has no command sandbox: a shell command runs once its permission check passes. A `deny`
rule, or a rejected permission prompt, is a permission denial, not a sandbox refusal: the child
returns BLOCKED with the command, and `SKILL.md` says how to handle a permission denial.

## Fixes and verifiers

A fix goes to the same `sessionID` and agent, with only the open findings. A verifier is always a
new child, started without a `sessionID`. Restart step 4 continues a RUNNING item through its
recorded `sessionID` only within the live session.

## Restart

From a new session, a RUNNING item's old child cannot be reached: `subagent` refuses its `sessionID`
as not a child of the current session. Inspect the item's write set with `git status` and `git diff`,
then dispatch it again as a new child, without a `sessionID`. After a server
restart inside the same session, OpenCode's background service resumes the running child and its
result still arrives: do not dispatch that item again while its child runs. A plain `opencode serve`
does not resume it: inspect the write set and dispatch a new child.

## The ledger

Put the ledger directory in the system temp directory. If a path outside the project raises an
`external_directory` permission prompt, an "always" answer for the ledger directory covers the
children's writes too.
