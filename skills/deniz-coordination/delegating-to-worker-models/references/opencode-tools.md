Read with this skill's `SKILL.md`; this file is part of its instructions.

## Your own subagents

Start workers with `subagent`. This harness reaches several model families natively, so
implementation and second-family review both go through it. When the user's configuration
names an agent for delegated work, such as a routing agent, use it and follow its rules for
`model`; otherwise leave `model` unset.

## Background runs

`subagent` returns at once, and the worker runs in the background. Its result arrives as a message
in your session. A message with `state="running"` is not the final report: work the worker started
is still running. Keep its text, because the next message holds only what the worker says later. A completion is not a check-in: read it and take the next step.
