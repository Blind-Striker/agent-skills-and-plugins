---
name: deniz-process.ketchup
description: 'Tell the user where things stand: what happened since their last
  message, what is still open, and which decisions wait on them. Use for
  "status", "sitrep", "what is left", "did we do everything" or "are you waiting
  for me?".'
---

# Ketchup

The user was away and has read nothing since they last wrote. Bring them up to date, and make every decision possible from your reply alone. This turn is read-only.

## Look first

- Check the state now: each pull request, run, agent and release this chat touched. Do not answer from memory.
- For "is everything done?", open the plan that was agreed, wherever it is: a page, an issue, another thread. Go through it item by item. Your own list of finished work does not show what nobody started.
- A decision is something only the user can give: a choice, an approval, access, a step that cannot be undone. Include one that you asked for earlier and that is still open. Work that you can do yourself is not a decision, and never invent one.

## Then write

1. **One sentence:** which decision you need, or that you need none.
2. **What happened,** under 100 words, one line for each thing the user asked for: done, running, failed, or not checked. Write the effect, not the work behind it. Name what was planned and not done, and any bug you found on the way.
3. **The decisions,** each one with your pick, what it changes, its risk, and its link. For a choice between options, give what each one brings and costs. When one decision covers several items, such as pull requests waiting for a merge, give each item its own line, the riskiest first; never replace them with a count. Write "unknown" for a fact you do not have.
4. **What you do next** without the user, in one line.

Use plain words and names the user knows. Leave out hashes, paths, commands and test counts unless a decision needs them. Work that still needs the user's answer is not done. With no news and no open decision, one line is the whole reply.

Draw a small diagram only when a connection is easier to see than to read.
