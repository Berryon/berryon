# 003 Separate canvas hydration from user edits

Recorded from the existing implementation.

A cached snapshot can be followed by a newer server snapshot. Store notifications
can flush on a later animation frame, after a synchronous loading flag is cleared.
Treating either snapshot as a local edit can schedule a save of stale state.

Apply snapshot loads through the store's remote-change boundary. Subscribe to
document changes with `source: "user"` in the autosave listener. Hydration must
neither mark the document dirty nor enter the pending delta. A subsequent local
edit must still be collected.

See `apps/web/src/components/canvas/tldraw-canvas.tsx` and the real-store async
flush regression in `apps/web/src/components/canvas/canvas-inner.test.ts`.
