/**
 * Disclosure affordance shared by every native `<details>` block on public pages.
 *
 * The glyph is a plus that rotates into a cross. Colour and ring change with the
 * state, but hover and open resolve to the same foreground tone so an open row
 * under the pointer can never lose its glyph against the fill.
 */
export function DisclosureIcon() {
  return (
    <span
      aria-hidden="true"
      className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border text-muted-foreground transition duration-300 group-hover:border-foreground/25 group-hover:text-foreground group-open:rotate-45 group-open:border-foreground/25 group-open:bg-foreground/6 group-open:text-foreground"
    >
      <span className="text-lg leading-none">+</span>
    </span>
  );
}
