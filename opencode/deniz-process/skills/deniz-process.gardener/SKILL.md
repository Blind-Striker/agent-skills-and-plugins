---
name: deniz-process.gardener
description: 'Find what a repository no longer needs: tests, code, comments,
  docs and agent rules that can go, and what brings them back. Use for "what can
  we delete?", "clean up this repo" or useless tests. Lists first, deletes only
  what the user picks. Not for a refactoring, one change under review or a
  finished branch.'
---

# Gardener

Agents add every day and nobody removes. You remove. A short list, or an empty one, is a good result.

This is not a search for bugs or security holes. For that, the user starts `@deniz-process.ponytail-audit`.

## 1. Take the bed

Use the files or the period the user names. Otherwise take what changed on the main branch in the last seven days, and everything that those changes left without a user. Leave out generated and vendored files. For each of product, tests, documents and agent rules, count the lines at the last commit before the period and now.

## 2. Find what can go

| Look at | It can go when |
|---|---|
| Tests | another test, the compiler or an analyzer catches the same defect; it passes with the behaviour broken; it breaks on a refactoring that no caller can see; it repeats a constant or a text |
| Code | nothing calls it; it guards against a case that its callers cannot produce; it is an option nobody sets, a wrapper that only passes a call on, or a fallback nobody asked for; it is a second helper for the same job |
| Suppressed warnings and skipped tests | the reason is gone, or no reason was ever given: list the real fix |
| Comments | they repeat the code or tell its history |
| Documents and agent rules | the code or another page already says it; the plan is finished; the rule names something that is gone |

Search the whole tree before you call something unused: configuration, scripts, and names built from strings too. Look also for a written rule or a recorded reason that asks for the thing. If there is one, it is not a row: name it under "Left alone", or under the sources when the rule itself causes the growth.

**Keep** the only guard for access, secrets, money, saved data, a file format or a protocol, and the only test that fails when a bug that really happened comes back. When you are not sure, it stays: put it under "Left alone".

## 3. Find the source

When the same kind of growth is there twice, look for what asked for it: a line in `AGENTS.md`, a skill, a template, a brief, or an old file that agents copy. Propose to change or delete that line. Propose a new rule only when no line can be removed, and prefer a type or an analyzer to a sentence. For a mistake that comes back rather than a leftover, use `deniz-process.mulch`.

## 4. Show the list and stop

At most fifteen rows, the largest gain first. Leave out a row under ten lines unless it saves work that keeps coming back:

| # | What goes | Lines | Why nobody misses it | What still protects the behaviour |
|---|---|---|---|---|

Under the table: the sources from step 3, each with a letter; what you left alone and why; the growth since the start of the period; and what you did not look at. Then ask which numbers and letters to take. Change nothing before the answer.

## 5. Delete what was picked

- Delete only the picked rows, one commit for each kind, with nothing else in it.
- For a test, first show that the protection you named works: break the behaviour once, see that check fail, and undo the edit by hand. If nothing fails, the test stays.
- For a document, first show where each removed statement still stands.
- Run the repository's checks once at the end. If something breaks, put that row back and say so.
- Report the lines removed, the rows you put back, and the totals now.
