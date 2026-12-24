---
name: deniz-process.research
description: Investigate a question against high-trust primary sources and
  capture the findings in a cited Markdown note. Use when the user wants a topic
  researched, docs or API facts gathered, or reading legwork delegated to a
  background agent.
---

Spin up a **background agent** to do the research, so you keep working while it reads. Start it with a fresh context window.

Craft its dispatch the way the deniz-process.dispatching-parallel-agents skill teaches: focused
scope, self-contained context, and an explicit expected output.

Its job:

1. Investigate the question against **primary sources** (official docs, source code, specs, first-party APIs), not a secondary write-up of them. Follow every claim back to the source that owns it.
2. Write the findings to a single Markdown file, citing each claim's source.
3. Save it where the repo already keeps such notes, in the existing convention. If the repo keeps none, save it outside the repository. Say where.
