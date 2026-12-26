---
name: ask-deniz
description: "Use when unsure which skill or ceremony fits, or when asked which
  to use, across installed deniz Modules: process workflows, .NET, Aspire, and
  Akka. Manual ceremonies stay user-started."
---

# ask-deniz

Most of the time no skill name is needed: say what you want. A small, clear job needs none of these.

## Say it, and it starts

| Situation | Say | Skill |
|---|---|---|
| I do not know yet what I want | "let's brainstorm" | `$deniz-process:brainstorming` |
| I have a plan, find its holes | "grill it" | `$deniz-process:grilling` |
| This is too complicated | "ponytail", "the simplest version" | `$deniz-process:ponytail` |
| Let me see the idea in a small trial | "make a prototype" | `$deniz-process:prototype` |
| Look into this subject | "research it" | `$deniz-process:research` |
| A job of several days | "write a plan" | `$deniz-process:writing-plans`, then `$deniz-process:executing-plans` |
| Several agents are needed | "coordinate it" | [coordinator](#coordination) |
| Look at the finished work | "review it" | `$deniz-process:requesting-code-review` |
| What piled up and can be deleted? | "clean up this repo" | `$deniz-process:gardener` |
| The same mistake keeps coming back | "you did this again", "never again" | `$deniz-process:mulch` |
| I did not understand the last message | "explain it again" | `$deniz-process:wait-what` |
| Where are we, and what do you need from me? | "status", "what is left?" | `$deniz-process:ketchup` |

Brainstorming and grilling are not rivals. Grilling sharpens what you think; brainstorming decides
what to do about it and makes you say yes. On small work you will often only want one of them.

## Starts by itself

`$deniz-process:systematic-debugging` when something breaks, `$deniz-process:test-driven-development` for a
bug fix or when tests are asked for, `$deniz-process:verification-before-completion` before "done", and
most .NET, Aspire and Akka skills.

## Only by name, because the model cannot load it

| Situation | Skill |
|---|---|
| Hand this work to a new session | **`$deniz-process:handoff`** |
| What should we change, so that the next job goes better? | **`$deniz-process:retro`** |
| Is there anything unneeded in this change? | **`$deniz-process:ponytail-review`** |
| What is wrong in this repository: bugs, risks, dead weight? | **`$deniz-process:ponytail-audit`** |
| Write the decisions into the glossary and ADRs too | **`$deniz-process:grill-with-docs`** |
| Write the PR text | **`$deniz-process:pr`** |
| I work with tickets | **`$deniz-process:to-spec`**, then **`$deniz-process:to-tickets`**, then **`$deniz-process:implement`** |

## Less common

The user starts a **bold** name. The model can load the others.

| Situation | Skill |
|---|---|
| Start the grilling by its name instead of by "grill it" | **`$deniz-process:grill-me`** |
| The answer belongs to somebody else | **`$deniz-process:to-questionnaire`** |
| The effort is too big and foggy to plan | **`$deniz-process:wayfinder`** |
| Issues that other people opened pile up | **`$deniz-process:triage`** |
| Build all tickets of a spec in one run | **`$deniz-process:implement-spec`** |
| Run a written plan with a new subagent per task | `$deniz-process:subagent-driven-development` |
| Several independent failures or investigations at once | `$deniz-process:dispatching-parallel-agents` |
| Keep work apart from the current checkout | `$deniz-process:using-git-worktrees` |
| Act on review findings | `$deniz-process:receiving-code-review` |
| Merge or clean up a finished branch | `$deniz-process:finishing-a-development-branch` |
| Look for better module boundaries in existing code | **`$deniz-process:improve-codebase-architecture`** |
| Design the interface of a module | `$deniz-process:codebase-design` |
| Settle a term, or record a decision that is hard to reverse | `$deniz-process:domain-modeling` |
| List the shortcuts left on purpose | **`$deniz-process:ponytail-debt`** |
| Find evidence why a session was slow, costly or ignored a skill; retro then proposes the changes | `$deniz-process:diagnosing-superpowers` |
| Write text that an agent reads | `$deniz-process:writing-for-agents` |
| Test whether a skill changes behavior | `$deniz-process:writing-skills` |
| Make English text impossible to misread | `$deniz-process:asd-ste100` |
| Learn a subject over several sessions | **`$deniz-process:teach`** |
| Script the steps that only a human can do; it can write real secrets, so read it before you run it | **`$deniz-process:wizard`** |
| Design a factory of agents that turns tickets into merged code | **`$deniz-process:software-factory`** |
| Work strictly skill by skill in this session | **`$deniz-process:using-superpowers`** |
| Set up the issue tracker once for the ticket skills | **`$deniz-process:setup-matt-pocock-skills`** |

At a break in the work, [PHASE-BOUNDARIES.md](PHASE-BOUNDARIES.md) helps to choose between going on,
clearing, compacting, a subagent and a handoff.

## Rules for the agent

- For a "which skill?" question, recommend the row; do not start it. For an authorized task, use what
  fits, without ceremony that the work does not need.
- Never load a bold skill yourself. Give the user its name.
- A row is not the skill. Never use it as a reason to skip a step: say what the step produces and let
  the user decide.
- An approved scope, executor or checkout is not asked again. A request for a plan authorizes a plan,
  not implementation.
- Choose inline work, one subagent or a full plan by judgment, and say which in one line. Only when you are genuinely torn, ask once, with your recommendation.

## Optional Modules

The .NET, Aspire, and Akka.NET routes live in [references/dotnet.md](references/dotnet.md): read it
only for .NET work. Each of its sections applies only when its named Module is installed. Before you
load a model route, check that its exact name is in the harness's skill catalog. If it is not, say
which Module supplies it, and do not install anything. Manual skills may be hidden even when they are
installed: offer their names without calling them missing. The two specialist agents named there are
agents to delegate to, not skills or slash commands.

## Coordination

Applies only when the `deniz-coordination` Module is installed.

`$deniz-coordination:coordinator` splits a job between several agents, or hands a piece of work to one.
