# REVIEW: Introducing Berryon (second cut)

## Creative calls

- Storyline A, "The result first", was built without a stop, as asked. B ("Friday, 18:40") and C (one file all the way, as an endless zoom) are in `STORYLINES.md`.
- **The look is the brand's own:** the app's yellow primary `#FDF69B` as ground, the app's `#131316` as ink, Inter 900 / Noto Sans SC 900. The first cut's cream paper with serif italics is banned in `SPEC.md`.
- **Every product shot is real footage.** The demo stage was rebuilt to match the live canvas page: Agent panel docked left with the real `CanvasProjectMenu` header, the real `CanvasRailToolbar` and `CanvasNavigationPanel`, and the canvas framed in the area the panel leaves free. It is recorded at 2× (2880×1800) on the virtual clock. The window is never tilted, and the camera only morphs a clip box and pans and zooms inside the footage.
- **Localisation:** every localised string and the footage path are root variables, so `rows.json` renders both cuts from one project. That is why the film lives in one root composition instead of sub-compositions; it is the reason for the structure warnings kept below.

## Measured

- `check`: no errors.
- **Stutter:** frame-difference scan of the English render, flagging duplicates mid-motion and spikes.
  - The only duplicates were the hook: the launch film is 24 fps. It is now resampled to a true 30 fps (`fetch-assets.sh`), and a rescan shows 0 duplicates in the hook.
  - The remaining spikes are intended: the source film's own cut at 1.4 s, the punch-in cut at 30.0 s, and the two colour floods.
- **Review sheets:** read all four. Every P0 is fixed:
  - the end-card lockup was hidden under the ground flood;
  - the compare title collided with the window;
  - the drop shot showed a small photo in an empty window;
  - the film card mostly showed "generating".
- **Text:** both cuts checked at the wrap points ("Three models, / side by side"; "跟 Agent 说一次需求" on one line).

## Not checked by anyone

- **Sound:** there is none (`film_silent`). The music catalog needs a HeyGen sign-in (`npx hyperframes auth login`), and nothing was heard.

## Weakest shot

Shot 10 ("Every layer comes apart"). The layers land on top of each other, so only the espresso being dragged out shows that they are separate. With more time: fan the five layers apart in the app script, then let the cursor drag one.

## Warnings kept on purpose

- `timeline_track_too_dense`, `nested_structure_needs_subcomposition`, `duplicate_media_discovery_risk`: batch renders only set root variables, so the localised clips stay in the root composition.
- `film_silent`: waiting for a music source.
