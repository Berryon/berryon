# 007 The Agent shows a draft of replies that need no review

The Agent used to show no text until the model had finished the whole reply. Output processors can
reject a step after the model stops, and rejected prose must never be published as the answer.

`reviewStep` already accepts some replies without asking a reviewer: no tool call, no earlier tool,
no recorded action or task, and no deliverable ledger. `isUnreviewedReply` holds that condition, and
both the review and `live-draft.ts` call it, so they cannot drift apart. Only those steps are
drafted. Any other project state, a required tool, or an earlier correction in the run keeps the
previous behavior.

A draft is an additional `message_draft` SSE event: `text` is appended, `reset` drops what was shown.

- The final path is unchanged. It runs the same checks, sends the same `message_delta` events and
  stores the same records. Drafts are not stored, billed, replayed or added to model history.
- Text is cut at complete lines or sentences, outside open tags, brackets, code spans, positions and
  table headers, and goes through the same rendering as the final text. If anything internal is still visible, or
  the language looks wrong, the step stops drafting.
- A tool call, an unknown stream chunk, a rejected step or a new step withdraws the draft.
- A lead-in such as "I'll read the canvas first" would flash before every tool call, so a draft
  starts at 160 characters. Chinese, Japanese and Korean characters count twice. A longer text that
  ends in a tool call is still visible until that call starts.
- Draft writes are not awaited, because a stalled client must not hold up the model stream. While a
  write is pending, text accumulates for the next one. A failure while drafting only ends the draft.
- Every update renders the text again, so the interval grows with length to keep the work linear.

In the browser, the draft lives outside chat history and belongs to one request. The message bubble
renders it with the key of the final text segment, which then replaces it without a remount. The
"responding" line sits below visible text: removing a line above it makes the browser shift the
scroll position, which would stop the panel from following the reply.
Clients that do not know the event ignore it.
