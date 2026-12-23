---
name: deniz-process.implement
description: Implement a piece of work based on a spec or set of tickets.
metadata:
  opencode/autoinvoke: false
---

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it (and its spec, if any) from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

When the work fixes a bug or the spec or ticket asks for tests, call the `skill` tool with "deniz-process.test-driven-development", at pre-agreed seams.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Once done, commit your work to the current branch.

Then call the `skill` tool with "deniz-process.requesting-code-review" to review all commits made in this session, with the parent of the first one as `BASE_SHA`. Commit any fixes on top.
