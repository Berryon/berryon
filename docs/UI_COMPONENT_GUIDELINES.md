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
