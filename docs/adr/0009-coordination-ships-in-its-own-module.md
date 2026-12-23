# ADR-0009: Coordination is one page in its own Module

Date: 2026-12-23
Status: Accepted

## Context

An agent that splits a job between other agents needs a few rules: when a team is worth it, what each
agent is told, who may change which file, and how the parts are joined and accepted. How agents are
started, waited for and stopped is a different matter, and the tool the user works in owns it. The
curator works in T3 Code, which reaches every provider it lists through its own delegation tools.

This Module once held six skills and a dispatcher: a coordinator mode, a delegation craft with a long
worker contract, model profiles, notes for T3 Code, a verified multi-agent ceremony, and a .NET
application that ran workers out of process. Each part answered a real failure, and together they made
every hand-off bigger. In a sample of the curator's own work, a plan or a brief was the most common
origin of tests, checks and documents that nobody had asked for, and reviews almost only added. The
dispatcher was no longer used.

## Decision

`deniz-coordination` holds one skill, `coordinator`, and it is one page.

- **What it says.** Work alone by default. With a team, plan the parts, give each agent a short card,
  let one agent write each file, join the parts and run the full checks once, and let one fresh
  reviewer read the finished change. Code that deletes data, guards access, runs concurrently or moves
  existing behavior gets a stricter review.
- **The card is the whole bar.** A worker adds no test, check, option or document above it.
- **What it leaves to others.** It leaves starting, waiting for and stopping agents to T3 Code, and
  gives no command for it. It names no model. The lead lists the
  roles and asks the user once which model takes which.
- **Who starts it.** The user or the model, so a lead opened from a brief can load it.
- **Where it ships.** To every harness, with no dependency on another Module.
- **Rejected.** Keeping the six skills with shorter texts, because the rules that enlarge the work
  were spread over all of them. Keeping the dispatcher beside the page, which costs a .NET toolchain,
  a CI job on three systems and a large test suite for a tool nobody runs. Moving the page into
  Process, which would give Process users a rule for teams they may not want.

## Consequences

- The page protects less than the old text did. It has no measured model profiles, no worker contract
  beyond the card, no ledger of runs, and no write fence. If work with several agents starts to fail
  in a way the page does not cover, add the one missing rule to the page.
- Repositories that name the removed skills in their own agent instructions need an update.
- No skill bundles a .NET application any more, and the .NET CI job is gone. `validate` still knows how a
  bundled .NET file-based app is run, because an upstream skill may ship one.
- Reversal trigger: the curator again needs to run workers outside the tool they work in. The removed
  package is in Git history before this decision.
