# Node canvas UI redesign

Status: in progress, 2026-12-28. Integration branch: `feat/flow-ui-redesign`.

## Why

`/flows` was built as a copy of another product's old canvas. It has its own design system: about
10,000 lines of CSS, 512 hard-coded colours, 14 corner radii and 115 hand-made buttons. Next to the
design canvas and Home it looks like a different product, and several surfaces are hard to use.

The goal is one product. A person who knows the design canvas (`/canvas/:id`) must recognise every
part of the node canvas: same shell, same Agent, same menus, same words.

## Rules for every surface

1. **Reuse before styling.** Use the design canvas component, or extract its presentational part
   and use it from both. Next choice: `components/ui`. Writing a new visual component is the last
   choice. The design canvas must look and behave exactly as before.
2. **No private design system.** Use Tailwind with the semantic tokens (`bg-popover`,
   `border-border`, `text-muted-foreground`, `bg-primary`). No hex or rgba values, no new `.css`
   files. Delete the `nf-*` CSS of a surface once it is converted. CSS stays only for what React
   Flow needs.
3. **Same scale as the design canvas.** Text 11, 12, 13 or 14 px, weight 400 or 500 (600 only for
   a panel title). Icon buttons 28 or 32 px. Floating bars are `rounded-full` or `rounded-2xl`,
   `border-border/80 bg-popover/75 backdrop-blur-md`. Phosphor icons, 16 px, regular weight.
4. **One primary action per screen.** Yellow `bg-primary` is for that action only. No green, blue
   or amber status text. Running work uses `Shimmer`. Errors use `text-destructive`.
5. **Show less.** A control that is not useful now is not shown. No helper sentences that repeat a
   label. No counts, ids or tool names that a creator does not need.
6. **Nothing covers the work.** Popovers, toolbars and composers stay inside the visible canvas
   area (between the docked panels) and do not sit on top of each other.
7. **Every state is designed**: empty, loading, running, partial failure, failure, done, long text,
   Chinese and English, 1280 px and 390 px wide, keyboard only, reduced motion.
8. Old projects keep opening. The saved document format does not change; removing a surface never
   deletes its data.

## Decisions

### Removed from the canvas

| Surface | Decision |
| --- | --- |
| Bottom "Film" bar and its drawer (timeline, storyboard, voiceover, consistency) | Remove. A full-screen film editor replaces it, see below. |
| Storyboard tab | Remove. The canvas and the Agent are the storyboard. |
| Voiceover tab | Remove. Voiceover is an audio node. |
| Consistency tab | Remove. The Agent checks results. |
| Batch queue | Remove from the UI. Running a selection or group, and the Agent, cover it. |
| Left vertical tool rail | Remove. Its tools move to the bottom centre toolbar. |
| Top right Export, balance and "Flow Agent" buttons | Remove. Export belongs to the film editor, balance and the panel toggle to the Agent panel header. |
| Three built-in two-node templates | Remove. |
| History panel | Merge into Assets as "Generated". |
| Hide connections, snap to grid, help button | Move into the canvas menu. |
| Six pin colours in the context menu | Remove from the menu. Existing pins still render. |

### Shell

Same geometry as the design canvas.

- Left: the Agent panel, docked, open by default, resizable, collapsible with `⌘/`, dockable to the
  right. Its header holds back, project menu and balance, as on the design canvas. When it is
  collapsed the project menu moves to the top left of the canvas and the Agent launcher appears.
- Top left of the canvas: `Assets`. Top right: tasks (only while something is running or failed),
  then `Film` (only when at least one video is ready), then `Share` in yellow.
- Bottom centre: select/hand, then add Text, Image, Video, Audio, then upload.
- Bottom right: minimap, zoom out, percentage menu (fit, 100%, snap, connections), zoom in.
- Canvas background uses the design canvas background theme. No pure black.
- Save state is shown only while saving for long, or when saving failed.
- An empty canvas points to the Agent: one line, three starting ideas with real pictures or icons,
  and the add tools below. The ideas fill the composer; they do not send.

### Agent

The Agent panel **is** the design canvas Agent panel with another tool set.

- Same panel frame, message bubbles, markdown, process trace, question card, error card, balance
  card, retry, thinking indicator, composer, round send/stop button, `@` references and attachments.
- Tool activity is one collapsed process trace, not a list of green lines.
- Messages are always in the order they happened.
- The approval card shows what will be made as thumbnails or type icons grouped by step (character,
  keyframes, videos), one total, one primary button with the price, and a quiet dismiss. The reply
  text never repeats the node list or the price.
- While running, the same card becomes progress and shows results as they arrive. Clicking an item
  finds the node. When done it collapses into the message as a result strip.
- After a failure: what failed, why in plain words, that it was not charged, and one retry button.
- "Ask first / Auto up to $X" is a chip in the composer row, where the design canvas has its model
  chip.
- Undo is a quiet icon action under the message it belongs to.
- Prices are never rounded down. The text and the button show the same number.

### Nodes

- A node has the shape of its content. A 9:16 video node is a 9:16 box before, during and after
  generation. No letterboxing.
- Generation never makes nodes overlap. Nodes placed by the Agent use the real shape of their
  format, and a result that changes a node's height pushes the nodes below it.
- Media fills the node. Title sits above it as on the design canvas. Video plays on hover; full
  controls appear only when the node is selected.
- Generating and failed states match the design canvas placeholders. Text stays readable at any
  zoom above 40%.
- Ports appear on hover or selection. Selected edges are visible, others are quiet.

### Selected node

- One floating toolbar above and one composer below, the same components and sizes as the design
  canvas. Frequent actions have labels; the rest are under "More".
- The composer opens where there is room (below, above or beside) and follows the node.
- Model, format, length, reference and price controls are the design canvas ones.
- The text node edits in place. AI writing actions are in its toolbar, not a separate panel.
- All dialogs for image and video tools share one layout: preview left, controls right, price on
  the primary button.

### Assets, tasks, share, menus

- Assets is the design canvas resource drawer with tabs: Generated, Uploads, My templates,
  Subjects. Search in canvas is `⌘F`.
- Tasks is the design canvas task centre.
- Share is the design canvas share popover, not a page-blurring modal.
- Context menus use the shared menu, at most two groups plus Delete, and show only actions that
  apply.

### Film editor

Opened from `Film`. It is a full-screen surface with one job: put finished clips in order and
export one file.

- Large preview with play. Below it one clip strip: thumbnails as wide as their length, drag to
  reorder, drag the edges to trim, remove, add from the canvas. Below that one music track.
- Right side: only the settings of the selected clip or track.
- Top right: one `Export` button. Its menu offers MP4, then "Project for Premiere / DaVinci" and
  "CapCut draft".
- Subtitles, ducking, bit rate and transition are defaults with one "Advanced" section.
- It ships only when it is good. Until then the `Film` button does not exist.

## Work split

| Part | Owns |
| --- | --- |
| Shell | `pages/node-flow/index.tsx`, `workbench*`, `chrome-*`, `node-flow-overlays.tsx`, minimap, empty state, save status, shortcuts, removal of the film dock and batch queue |
| Agent | `flow-agent-*`, `lib/agent/*flow*`, `pages/node-flow/*agent*`, shared extraction from `components/canvas/chat-*` and `agent-*`, Flow Agent reply rules in `apps/api` |
| Nodes | `nodes*`, `edges*`, `audio-node*`, `stack-cards*`, `group-*`, `results-gallery*`, `media-preview*`, node sizes and Agent placement |
| Selected node | `composer*`, `prompt-*`, `image-parameters*`, `model-picker*`, `mention-*`, `reference-*`, `text-ai-panel*`, `audio-*panel*`, `ai-image-edit*`, `image-*-dialog*`, `video-*` dialogs, selection toolbars |
| Panels | `library*`, `history-*`, `templates*`, `subjects*`, `tasks-popover*`, `flow-share-dialog*`, `context-menu*`, `create-menu*`, `node-search*` |
| Film | new `film-editor*`, `timeline*`, `editor-handoff*` |

A part does not edit another part's files. If it needs a change there, it writes the request in its
report.

## Acceptance

Each part is reviewed from screenshots placed next to the same state of the design canvas. "It
works" is not enough: if the two look like different products, the part is not done.
