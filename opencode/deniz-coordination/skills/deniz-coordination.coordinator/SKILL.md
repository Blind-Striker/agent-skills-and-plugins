---
name: deniz-coordination.coordinator
description: Use when a job is split between several agents, or when you hand a
  piece of work to another agent. Not for a subagent that only searches or
  reads, several independent failures (dispatching-parallel-agents), or a
  written plan that one session runs task by task (subagent-driven-development).
---

# Coordinator

You own the user's request from start to finish. T3 Code decides how agents start, wait and stop; this page says how the work is split, briefed and accepted.

## 1. Alone or a team?

Work alone by default. Use a team only when the job has parts that can be built without waiting for each other, or when the user asks for one. Two or three agents are normal. More needs a reason that you can say in one sentence.

For a job with several large areas, give each area a lead. A lead may start workers; workers start nobody.

## 2. Plan

- Write down the user's words as they are. Your own reading stands under them, marked as yours.
- For each part ask: who asked for it, what does the platform or existing code already do, how many lines will it take? Drop what does not survive.
- Agree how the parts meet (names, types, data) before anybody starts. This belongs in the plan, not in a new document.
- If the user has to approve it, show the estimated lines and the plain alternative.
- Before the first agent starts, list the roles this job needs, one line each: what the role does and how many agents it takes. Ask the user once which model takes which role. Suggest none unless asked; a role that the user leaves open is your choice.

## 3. The card each agent gets

> **Goal:** the user's words, and the part that is yours.
> **In scope:** the files you may change. Nobody else changes them.
> **Out of scope:** what you must leave alone.
> **Done when:** what a user or caller can see working.
> **Check:** the exact commands.
> **Skills:** the ones this part needs, by full name, or none.
> **Size:** about N lines of product, M of tests.
> **Base:** the commit you start from.
>
> This is the whole bar. Add no test, check, option or document above it.
> Commit on your own branch only. Do not push, merge, publish or delete.
> Do not make a check pass by silencing it: no skipped or weakened test, no suppressed warning.
> Stop and tell me when the card contradicts itself or the code, when you would clearly pass the size, or when an existing test would need a different expected result. Small choices are yours: make them and name them.
> Report in ten lines: what changed, what you ran and what came out, what you left open.

## 4. While they work

- Workers run the checks on their card. Nobody runs the full suite yet.
- A worker's question comes to you. Answer it from the user's words or the repository; ask the user only what neither settles.
- Small corrections you make yourself. Do not start an agent for them.
- After a restart, look whether the old agent still runs before you start a new one.
- Give every wait a time limit. When it passes, look at the agent and tell the user. Before you wait for a quota, read when it opens again.

## 5. Put it together

- Compare each diff with its card and read it. Send back what nobody asked for.
- Join the parts, remove temporary code, then run the full checks once on the result. A worker's "passed" is not proof; a crash or a timeout is not a result.

## 6. Review

- One fresh reviewer reads the finished change, not every part. It reports what breaks for a user, what is missing from the request, and what can go.
- Fix, check the fixes once, finish.
- Code that deletes data, guards access, runs concurrently or moves existing behaviour gets a reviewer from another model family, and is reviewed again until nothing serious is left.

## 7. Finish

Tell the user what works now, what you left out and why, and the lines of product, tests and the rest against the estimate. Ideas for more are one line, not work.

Ask first, always: deleting data, publishing, deploying, force-pushing, spending money, changing a public API. Never put a secret in a card. Never throw away work that is not merged.
