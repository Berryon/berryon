# UI Component Guidelines

## Surface separation: Void workspace vs Marketing
- Public/marketing surfaces use the light editorial `.marketing` theme (`apps/web/src/marketing.css`).
- App/canvas workspace uses the monochrome **Void** theme (black/white/gray, content-forward). Never bring marketing accents or warm cards into workspace tool menus or panels.

## Monochrome Void restraint
- Use semantic tokens (`bg-card`, `bg-popover`, `bg-muted`, `border-border`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `text-primary-foreground`).
- Avoid raw colored Tailwind fills/borders (such as `bg-blue-*`, `bg-emerald-*`, `bg-amber-*`, `bg-red-*` badges/banners) and gradients on status bars or utility controls; reserve `text-destructive` for narrow error emphasis only.
- Keep panels compact and quiet; omit unnecessary secondary subheadings or marketing-style explanatory copy.

## Active Agent status (`Shimmer`)
- Ongoing Agent status text uses `Shimmer` (`apps/web/src/components/ui/shimmer.tsx`) with `active={true}` only during active phases (`analyzing`, `generating`).
- Set `active={false}` (or stop rendering shimmer) on `completed`, `failed`, or `cancelled` states.

## Interaction ownership

Use the shared `components/ui` primitives. A focused menu, picker or dialog owns its keys even when it portals outside the canvas. Let Radix dismiss the top layer. Preserve IME composition in custom key handlers with `isComposingKey(event.nativeEvent)`. For a custom non-Radix surface, set `data-canvas-shortcuts="off"` on its actual interactive root only while open. Keep tooltips descriptive and put interactive content in a popover.

### From a menu to another surface

Use the menu exit lifecycle so focus moves after the exit animation. Scope the handoff to the resource that owns the action. Reopening the menu, switching projects or unmounting cancels a pending handoff.

```tsx
const handoff = useMenuHandoff(projectId);
return (
  <DropdownMenu onOpenChange={handoff.onOpenChange}>
    <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
    <DropdownMenuContent onCloseAutoFocus={handoff.onCloseAutoFocus}>
      <DropdownMenuItem onSelect={handoff.onSelect(() => setPickerOpen(true))}>
        {label}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);
```

Mount the destination outside the closing menu. Use a persistent anchor for placement and return keyboard focus to the opener on Escape. Leave native file selection in the originating user gesture. The `menu-handoff` invariant checks inline selection handlers for timers, animation frames and simulated clicks on queried elements.

### Editing, confirmations and drags

- Mount `InlineRenameInput` once per edit. Supply the original name and use `onRename` for saving. Use `onDone` for closing the editor. Restore focus only on keyboard completion so a click elsewhere keeps its destination.
- Use `useConfirm` or `usePrompt` for ordinary decisions. They share a queue and resolve with false or null on cancellation. A caller must recheck that its target is still valid before mutating it.
- Use `usePointerDrag(scope)` for window-level drags. Only the initiating pointer can finish. Clear temporary visuals in `cancel` as well as `finish`. Live mutations need their own rollback if cancellation should revert them.
- Test a selected shape with Delete and Backspace inside the overlay, one Escape per layer, focus restoration and normal canvas deletion after dismissal. Include composition, cancellation and scope changes where applicable.
