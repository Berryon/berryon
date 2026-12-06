# Agent Design Principles

**More context, less control.** When the Agent makes a wrong decision, first ask what it could not
see. Give it the missing facts in structured form and let it decide. Add a code rule only when the
decision belongs to one of the hard categories below.

Keyword and regex rules over user wording look precise in the cases they were written for and fail
silently on the next phrasing. They also hide the real gap: the model lacked context. Every rule
that decides intent from wording is technical debt.

## Who decides what

| Kind of decision | Mechanism | Examples in the codebase |
| --- | --- | --- |
| **1. Hard invariant.** Money, permissions, data integrity, irreversible effects, decidable from structured data (IDs, amounts, ownership, revisions). | Deterministic code. Never delegated to a model. | Credit reserve/consume/refund idempotency, media resource ownership checks, canvas `baseRevision` conflicts, schema validation of tool input. |
| **2. Safety judgment over language or images.** | Code enforces the outcome; LLM classifiers make the judgment; a lexical list is only a fallback floor when classifiers are unavailable. | Generation moderation: parallel written-policy reviewers judge requests and outputs. A multilingual lexical list still blocks alongside them today; under this principle it should shrink to the floor. |
| **3. User intent.** Which image to edit, edit vs. new, how many outputs, which reference plays which role. | The main model, given richer structured context. If a backstop is needed, use an LLM verifier or ask the user to confirm; never parse the wording. | Revision lineage and branch heads in the reference catalog; `referenceIds` in role order; `ask_user` when two targets are equally plausible. |
| **4. Fixed-format parsing.** | Regex or a parser is fine. | URLs, hex colors, pixel dimensions, aspect ratios. |

A paid or irreversible action whose intent is still uncertain after the model has full context is
resolved by asking the user, not by a guess in code.

## Prefer context over control

Before adding a rule, check whether one of these would let the model decide correctly:

- **More history.** The model sees too little of the conversation when the history window is
  small. Widen it or summarize it before adding a rule that reconstructs lost intent.
- **Structured project state.** Version lineage, branch heads, task outcomes, settled credits,
  brand assets and the role of each reference should be readable by the model as data, not
  inferred from wording.
- **Long-term memory.** Facts the user supplied (copy, prices, approved elements) belong in project
  memory the model can read in later turns.
- **Seeing the work.** When a decision depends on pixels, give the model the image, not a text
  description of it.

## Reviewing a new rule

A rule that constrains an Agent decision needs a reviewer to answer:

1. Which category above does it belong to? Category 3 rules must not use keyword or regex intent
   detection.
2. What context was missing, and why can't the model receive it instead?
3. What happens on a phrasing the author did not anticipate: does it fail safe (ask or allow), or
   does it silently take a paid or irreversible action?
4. Does it contain wording, brand names or values copied from a specific conversation or test
   case? That is overfitting; generalize it or remove it.

Validate a behavior change with paraphrases (same intent, different wording, same expected
behavior) and counterexamples (similar wording, different intent, different behavior), not only
with the case that motivated it.

## Printed copy in generated artwork

Image and video tools take visual direction in `prompt` and the ordered lines to add in
`visibleCopy`. Both chat runtimes check the lines before paid submission. The renderer receives
the approved wording in its original script and order. An empty list instructs it to add no new
lettering. The model chooses whether a committed brand name belongs in the artwork.

A complete source value can authorize a line after Unicode, whitespace and currency normalization.
A match inside prose needs a semantic check because the surrounding words can change its meaning.
The check uses user messages and answers, project decisions and constraints, selected asset text,
the applied Brand Kit, and user-stated reference cards. Card roles and usage instructions travel
with their descriptions. File locations, generated-image prompts and inferred cards supply no copy.

Unresolved lines share one verifier turn per generation attempt. Each approval needs a verdict for
that line and a quotation present in the submitted evidence. The request uses up to 16,000
characters of evidence, a 2,500-token output limit and a 10-second deadline. Missing evidence,
invalid results and verifier outages fail closed on unresolved lines before credits can be spent.
The Agent can retry with supplied wording or ask the user. Source matches and empty lists need
zero verifier calls. This check covers the declared lettering. The image or video provider follows
the lettering instructions when rendering the pixels.
