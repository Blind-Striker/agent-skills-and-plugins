# OpenCode 2 Tool Notes

Skills here already name OpenCode's own tools: the `skill` tool loads a
skill, and `Subagent (general)` marks a subagent dispatch. These notes
cover what those words leave out, for OpenCode 2.4 and later. When this
file disagrees with your actual tool list or with the `subagent` tool's
own description, trust the tool.

## Dispatch

- `Subagent (general):` means one `subagent` call with `agent: "general"`,
  a 3-5 word `description`, and the filled template as `prompt`. Choose
  another agent only from the "Available subagents" list in the `subagent`
  tool's description. `explore` is the search agent; it cannot edit files.
- A call without `sessionID` starts a new child session with an empty
  context. Put everything the child needs into `prompt`. OpenCode cannot
  copy your conversation into a child.
- Every call returns at once, and the child runs in the background.
  Children overlap even when you start them in separate responses. To run
  them one after another, wait for one child's final result before you
  start the next.
- `general` cannot ask the user a question, so a child that lacks
  information must say so in its report.

## Model and variant

- `model` is `"providerID/modelID"` or `"providerID/modelID#variant"`. The
  variant selects one of the model's presets, usually its reasoning
  effort. An unknown model fails the call. An unknown variant fails the
  call, and the error lists the variants that exist. Look up exact IDs
  with the `models` tool.
- Without `model`, the child runs the agent's configured model. If the
  agent has none, the child runs your session's model and variant. A
  `model` without `#variant` runs that model's default variant, not yours,
  so write the variant when the model has any.
- The `subagent` description says to set `model` only when the user asks
  for one. A loaded skill's model-selection rules count as that request.
  If your human partner has given you model routing rules, they decide the
  value.

## Fix rounds

- Each call returns the child's `sessionID`, and each result message names
  it again. Record it: it is the implementer's identity.
- To resume an implementer, call `subagent` again with its `sessionID`,
  the same `agent`, and only the open findings as `prompt`. The child keeps
  its context and its model. This works when the child is idle and when it
  is still running, but only for children of your own session.
- A `sessionID` with a different `agent` switches that child to the new
  agent and, if that agent has a configured model, to that model. For a
  fresh implementer, leave out `sessionID`.

## Waiting

- When a child goes idle, a message that starts with
  `<background-result kind="subagent" sessionID="..." state="..."` arrives
  in your session and starts a new turn if you were idle. Another one
  arrives after each later round of work. Children also
  report after a restart of OpenCode's background service; a plain
  `opencode serve` does not resume them.
- `completed` is the final result. `error` and `cancelled` mean that the
  child failed or was stopped.
- `running` is not a final result: the child ended its turn, but work it
  started still runs, listed under "Background work still running". Keep
  its text, because the next message holds only what the child says later,
  and wait for that message before you build on the work. If the only work
  listed is a shell that never ends by itself (a server, a watcher), treat
  this report as final.
- No tool waits for a child. Do not sleep or poll. Work on something that
  does not touch the child's files, or tell your human partner what you
  launched and end your response. Where a skill says to wait in bounded
  stretches, ending your response is the wait.
- If your human partner stops your turn, a running child keeps working.
  Do not start a second child for the same task.
- A finished child stays available: continue it by `sessionID` at any
  time.

## Nesting

`experimental.subagent_depth` in the OpenCode config limits nesting.
Before OpenCode 2.6 the default is 1 and `general` cannot dispatch, so
only the top-level session can. From 2.6 the default is 2, and a `general`
child can dispatch its own children. `explore` never can. A call beyond
the limit fails with "Subagent depth limit reached". The value 0 turns
dispatch off for every session; if your own call fails with that error,
you have no subagent tool.

## Running a whole plan one layer down

Claude Code can run subagent-driven development inside ONE orchestrator
subagent on a cheaper model. Do it on OpenCode only when your human
partner asks for it. From OpenCode 2.6 `general` can be the orchestrator.
Before 2.6 it needs your human partner's configuration first:
`experimental.subagent_depth` of 2 or more, and an agent in subagent mode
that is allowed to call `subagent`; your human partner names that agent.
Dispatch the orchestrator with the plan path and the instruction to use
subagent-driven development end to end. It sends you a message with
`state="running"` each time it waits for a child of its own: end your
response without acting on it. Its final message must carry the "Rulings
I made" and "Deferred minors" lists verbatim. Relay those lists; do not
summarize them. Do this only for a whole plan, never for one task.

## Todos

OpenCode 2 has a `todowrite` tool only when your human partner turned on
`experimental.todo`; it is off by default. If your tool list has it, use
it for a skill's checklist, and send the full list on every call. If not,
never call it: track the checklist in Markdown, in the ledger or plan file
the skill already keeps, or, when it keeps none, in a visible Markdown
checklist whose lines you tick as each is done. A ledger stays the record
in both cases.

## Step limits

An agent with a `steps` limit loses its tools at its last step and must
reply with what it did and what is left. A child whose report says that it
ran out of steps has not finished its task: handle it as BLOCKED.
