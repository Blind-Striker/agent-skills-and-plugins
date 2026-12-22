# Skill description length

Date: 2026-12-22

This note records what each harness does with long skill descriptions, and how shorter texts compared
with the old ones. It is dated evidence. The current rule is in
[Transformation and emission](../architecture/transformation-and-emission.md#description-length).

## What was changed

38 of the 100 model-visible skills had a description of more than 400 characters. Those 38 were
rewritten, and the other 62 were left alone. The total fell from 39,732 to 28,912 characters. Text was
removed when it repeated itself, repeated the skill body, or said something obvious. Rarer triggers and
real exclusions stayed, some of them after the first 400 characters.

## What each harness does

Measured without model calls, with a scratch home and a local stub endpoint or the harness's own
prompt dump. "Complete" means that the whole description reaches the model.

| Harness | Old texts | New texts |
| --- | --- | --- |
| Claude Code 2.1.355, `skillListingBudgetFraction` 0.04 | 100 complete | 100 complete |
| Claude Code 2.1.355, fraction 0.01, 200,000-token model | 59 complete | 71 complete |
| Codex 0.177.4 and 0.179.0, descriptions on, `skills.max_context_tokens` 10,000 | 62 complete | 99 complete |
| Antigravity `agy` 1.5.31 and 1.6.2 | all fit, about 8,000 characters free | all fit, about 19,000 free |
| Grok Build 1.0.112 and 1.0.116 | 38 cut | 11 cut, only after the main rules |

**Codex sends no descriptions by default.** The feature `omit_skill_descriptions` is stable and on in
0.176.0 and later (`openai/codex#65812`), and off in 0.174.0. The model then sees only names and
paths. `[features] omit_skill_descriptions = false` brings the descriptions back.

## Does a model still pick the right skill?

63 fixed tasks were written before any result was seen. Claude Sonnet 5.5 got the skill list and up to
16 tasks per call, without tools or other skills, and named the skill to load first. The lists were
tested twice: complete, and as Grok Build cuts them.

| Tasks | Complete, old | Complete, new | As Grok cuts them, old | As Grok cuts them, new |
| --- | ---: | ---: | ---: | ---: |
| 38, one per changed skill | 38 | 38 | 38 | 38 |
| 15 that are easy to confuse | 14 | 15 | 14 | 14 |
| 7 where no skill fits | 7 | 7 | 7 | 7 |
| 3 for the Aspire router | 0 | 2 | 0 | 2 |
| **Right, of 63** | **59** | **62** | **59** | **61** |

- The tasks that differed on the complete lists were repeated twice. The Aspire router tasks gave the
  same verdicts. The easy-to-confuse task passed with both texts in the repeats.
- One router task fails with every text: "Stop our Aspire app and clear all the data it stored" goes to
  `aspire-orchestration`. Its body has the forced-stop rule too.
- One filter question goes to `filter-syntax` instead of `run-tests` in three of the four lists.

**Limits.** This shows that the new texts lose nothing for this model. It does not show that the old
texts caused wrong choices on Grok, because the 38 skill tasks passed with the cut texts as well. No
Grok model was tested. One model, one run per list, and tasks written by the author of the texts are a
small sample.
