---
name: test-driven-development
description: Use when fixing a bug, or when tests are asked for — the red-green
  loop, the seam to test at, and one slice at a time
user-invocable: false
---

# Test-Driven Development (TDD)

## Overview

Write the test first. Watch it fail. Write minimal code to pass.

**Core principle:** If you didn't watch the test fail, you don't know if it tests the right thing.

Two things decide whether the loop produces tests worth keeping, and neither is the loop itself:
**where** you test — the seam — and **how much** you take per cycle — one slice.

## When to Use

Use when you fix a bug you can reproduce, or when the user, a ticket or a plan asks for tests.
Refactoring keeps its existing tests. For tests on code that already works, follow
[that section](#tests-for-code-that-already-exists).

**Exceptions (state the one that applies in one line; do not ask):**
- Throwaway prototypes the user asked for
- Generated code
- Configuration files

## Seams — Where the Test Goes

A **seam** is the public boundary you observe behavior at without reaching inside: the interface a
caller actually uses. Tests live at seams, never against internals. Code can change entirely; a test
written at a seam shouldn't. It reads like a specification — "user can checkout with valid cart"
names a capability — and survives refactors because it doesn't care about internal structure.

**Name the seam before writing the test.** Every cycle, say which boundary this test observes. If
you cannot name one, you are about to test an internal, and the test will break on the next
refactor while sleeping through real bugs.

**Put the seam to your human partner when the choice is consequential** — several boundaries would
work, the obvious one is expensive or slow, or testing there would drive a design change. You can't
test everything; agreeing the seams is how effort lands on critical paths and complex logic instead
of on every edge case. Ask: "What's the public interface, and which seams should we test?" Give each
proposed seam a one-line note on what it catches and what it misses.

A too-shallow seam gives false confidence: it exercises a stand-in rather than the pattern as it
occurs at the call site. **If no correct seam exists, that itself is a finding** — the architecture
is preventing the behavior from being locked down. Say so rather than testing an internal instead.

## One Slice at a Time

One seam, one test, one minimal implementation per cycle. Each test is a **tracer bullet**: it
responds to what the last cycle taught you.

**Never write all the tests first, then all the implementation.** Bulk tests verify *imagined*
behavior — you test the shape of things rather than what a caller experiences, the tests go
insensitive to real changes, and you commit to a test structure before understanding the
implementation you are about to write.

## Red-Green-Refactor

```dot
digraph tdd_cycle {
    rankdir=LR;
    seam [label="SEAM\nName the boundary", shape=box, style=filled, fillcolor="#ffe0b2"];
    red [label="RED\nWrite failing test", shape=box, style=filled, fillcolor="#ffcccc"];
    verify_red [label="Verify fails\ncorrectly", shape=diamond];
    green [label="GREEN\nMinimal code", shape=box, style=filled, fillcolor="#ccffcc"];
    verify_green [label="Verify passes\nAll green", shape=diamond];
    refactor [label="REFACTOR\nClean up", shape=box, style=filled, fillcolor="#ccccff"];
    next [label="Next slice", shape=ellipse];

    seam -> red;
    red -> verify_red;
    verify_red -> green [label="yes"];
    verify_red -> red [label="wrong\nfailure"];
    green -> verify_green;
    verify_green -> refactor [label="yes"];
    verify_green -> green [label="no"];
    refactor -> verify_green [label="stay\ngreen"];
    verify_green -> next;
    next -> seam;
}
```

### RED - Write Failing Test

Write one minimal test showing what should happen, at the seam you just named.

<Good>
```typescript
test('retries failed operations 3 times', async () => {
  let attempts = 0;
  const operation = () => {
    attempts++;
    if (attempts < 3) throw new Error('fail');
    return 'success';
  };

  const result = await retryOperation(operation);

  expect(result).toBe('success');
  expect(attempts).toBe(3);
});
```
Clear name, tests real behavior, one thing
</Good>

<Bad>
```typescript
test('retry works', async () => {
  const mock = jest.fn()
    .mockRejectedValueOnce(new Error())
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce('success');
  await retryOperation(mock);
  expect(mock).toHaveBeenCalledTimes(3);
});
```
Vague name, tests mock not code
</Bad>

**Requirements:**
- One behavior
- Clear name
- Real code (no mocks unless unavoidable)

### Verify RED - Watch It Fail

**MANDATORY. Never skip.**

```bash
npm test path/to/test.test.ts
```

Confirm:
- Test fails (not errors)
- Failure message is expected
- Fails because feature missing (not typos)

**Test passes?** You're testing existing behavior. Fix the test, unless existing code is what you
were asked to test.

**Test errors?** Fix error, re-run until it fails correctly.

### GREEN - Minimal Code

Write simplest code to pass the test.

<Good>
```typescript
async function retryOperation<T>(fn: () => Promise<T>): Promise<T> {
  for (let i = 0; i < 3; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i === 2) throw e;
    }
  }
  throw new Error('unreachable');
}
```
Just enough to pass
</Good>

<Bad>
```typescript
async function retryOperation<T>(
  fn: () => Promise<T>,
  options?: {
    maxRetries?: number;
    backoff?: 'linear' | 'exponential';
    onRetry?: (attempt: number) => void;
  }
): Promise<T> {
  // YAGNI
}
```
Over-engineered
</Bad>

Don't add features, refactor other code, or "improve" beyond the test.

### Verify GREEN - Watch It Pass

**MANDATORY.**

```bash
npm test path/to/test.test.ts
```

Confirm:
- Test passes
- Other tests still pass
- Output pristine (no errors, warnings)

**Test fails?** Fix code, not test.

**Other tests fail?** Fix now.

**"Other tests" means the project's suite, not just your file.** A
green run of the test you wrote is not a green suite. Before you call
the change done, run the project's test command (bare `pytest`,
`npm test`, `cargo test` — whatever the repo uses) even when your task
named only one test file. A scope statement in your task bounds the
deliverable, not your verification. Any failure that run shows —
including one you didn't cause — goes in your report by name; a red
test you watched scroll past and didn't mention is a report falsified
by omission.

### REFACTOR - Clean Up

After green only, and only what this slice touched:

- Remove duplication
- Improve names
- Extract helpers

Keep tests green. Don't add behavior.

**Structural work is not part of this step.** Reshaping a module, moving a boundary, splitting a
class that grew wrong — that is review's judgement, not the loop's, and doing it here quietly turns
one slice into an unreviewable change. Note it and take it to the
deniz-process:requesting-code-review skill.

### Repeat

Next seam, next failing test, next slice.

## Tests for Code That Already Exists

Use this when the user asks for tests, not for a change. The code works today, so nothing starts
red, and the red flags and the checklist below that expect a failing start do not apply.

1. **List defects, not methods.** Write down what could go wrong here that a caller would notice.
   Drop what the compiler, an analyzer or an existing test already catches. If a review or a gap
   report names the gaps, that is your list.
2. **For more than one class, show the list first:** the tests per class, the total, and the ones
   you would write. Write the ones the user picks.
3. **Write as few tests as catch the whole list.** Cases that differ only in their values are rows of
   one test, and a row that no defect needs goes.
4. **See each test fail once.** It passes at first, and that proves nothing. Break the code the way
   the defect would, see the test fail, then undo that edit by hand. Do not undo it with git: the
   file may hold other uncommitted work.
5. **The code can be the wrong one.** Take the expected value from the requirement or the
   documentation, not from what the code returns. If they disagree, keep the expected value, leave
   the production code alone, and report the bug with the failing test.
6. **Report** each test with the defect it catches, the command, its counts, and what you left out.
   The count must have grown by the tests you added. A new test project must be in the solution that
   CI runs.

## Good Tests

| Quality | Good | Bad |
|---------|------|-----|
| **Minimal** | One thing. "and" in name? Split it. | `test('validates email and domain and whitespace')` |
| **Clear** | Name describes behavior | `test('test1')` |
| **Shows intent** | Demonstrates desired API | Obscures what code should do |
| **At a seam** | Public interface, survives refactors | Private methods, internal collaborators, call counts |

When writing or changing any test, read [writing-good-tests.md](writing-good-tests.md) for the rules
that keep tests honest:
- Name the production change that would make the test fail — before writing it
- Assert on real behavior, never on mock behavior
- Derive expected values independently, never with the code under test
- Mock at system boundaries only; keep what the test depends on real
- Keep test-only code in test utilities, out of production classes

## Common Rationalizations

| Excuse | Reality |
|--------|---------|
| "I'll test after" | Tests written after pass immediately — which proves nothing. They may test the wrong thing, test the implementation instead of the behavior, or miss the edge case you forgot. You never watched it fail, so you never proved it can catch the bug. Test-first forces that failure. |
| "Tests after achieve same goals (spirit not ritual)" | Tests-after answer "what does this do?"; tests-first answer "what should this do?" Tests written after are biased by the code you already wrote — you verify the cases you remembered, not the ones you'd have discovered. Coverage without proof the tests work. |
| "Already manually tested" | Manual testing is ad-hoc: no record of what you covered, no way to re-run it when the code changes, easy to forget cases under pressure. "Worked when I tried it" ≠ comprehensive. Automated tests run the same way every time. |
| "Need to explore first" | Fine. Throw away exploration, start with TDD. |
| "Test hard = design unclear" | Listen to test. Hard to test = hard to use. |
| "TDD will slow me down" | TDD IS the pragmatic path: catches bugs before commit, prevents regressions, lets you refactor without fear. "Pragmatic" shortcuts mean debugging in production — slower, not faster. |
| "Manual test faster" | Manual doesn't prove edge cases. You'll re-test every change. |
| "I'll write all the tests, then implement" | Bulk tests verify imagined behavior. One slice at a time. |
| "No clean seam, I'll test the internal instead" | The missing seam is the finding. Say so; don't bury it in a brittle test. |

## Red Flags

- Code before test
- Test after implementation
- Test passes immediately
- Can't explain why test failed
- Can't name the seam the test observes
- Writing a batch of tests before any implementation
- Restructuring a module inside the REFACTOR step
- Tests added "later"
- "I already manually tested it"
- "Tests after achieve the same purpose"

**Each of these means: stop, and see one failing test for this slice, with its code disabled if you
already wrote it.**

## Example: Bug Fix

**Bug:** Empty email accepted

**SEAM** — the form submission interface callers use, not the validator inside it.

**RED**
```typescript
test('rejects empty email', async () => {
  const result = await submitForm({ email: '' });
  expect(result.error).toBe('Email required');
});
```

**Verify RED**
```bash
$ npm test
FAIL: expected 'Email required', got undefined
```

**GREEN**
```typescript
function submitForm(data: FormData) {
  if (!data.email?.trim()) {
    return { error: 'Email required' };
  }
  // ...
}
```

**Verify GREEN**
```bash
$ npm test
PASS
```

**REFACTOR**
Extract validation for multiple fields if needed — inside this slice only.

## Verification Checklist

Before marking work complete:

- [ ] Every new behavior was proven at a named seam, and each test that stays names the defect only it catches
- [ ] Watched each test fail before implementing
- [ ] Each test failed for expected reason (feature missing, not typo)
- [ ] Wrote minimal code to pass each test
- [ ] One slice per cycle — no batch of tests written ahead of implementation
- [ ] All tests pass — the project's whole suite, not only your file (see GREEN)
- [ ] Output pristine (no errors, warnings)
- [ ] Tests use real code (mocks only if unavoidable)

Close an unchecked box, or name it in your report.

## When Stuck

| Problem | Solution |
|---------|----------|
| Don't know how to test | Write wished-for API. Write assertion first. Ask your human partner. |
| Can't find a seam | Say so — it is a finding about the design, not a reason to test an internal. |
| Test too complicated | Design too complicated. Simplify interface. |
| Must mock everything | Code too coupled. Use dependency injection. |
| Test setup huge | Extract helpers. Still complex? Simplify design. |

## Debugging Integration

Bug found? Don't start here — start with the deniz-process:systematic-debugging skill, which builds
the red signal first and finds the root cause. It comes back to this skill for the regression test,
at a seam that exercises the real bug pattern.
