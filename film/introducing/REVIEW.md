# REVIEW: Introducing Berryon (third cut)

## Creative calls

- **One brand from start to finish.** PULP Blood Orange is invented for the film. The packshot, three key visuals, poster, story, lifestyle shots, scene, layers and every motion clip were made with the models Berryon runs.
- **Berryon is named first.** The film opens on the mark and the wordmark. The second cut opened on a full-frame image that shrank into the product; that opener is banned in `SPEC.md`.
- **The Agent and the canvas are one product.** Every framing of the app keeps the Agent panel (app x 0–400) in view. Push-ins are anchored to the left edge instead of cutting the panel off.
- **Notes on the second cut, now in the demo script:**
  - Auto stays on: the image list scrolls, then the video list.
  - The copy is "Keep the one you like best" / "挑最满意的一版".
  - The can is dragged straight down out of the layered scene, inside the frame.
  - The film comes from an Agent turn: the message, the generating task card, then the card on the canvas.
- **Self-hosting** is the real `docker compose -f docker-compose.selfhost.yml up -d`. Each service in the compose file reports in turn, then "Deployed" / "部署成功" lands with seeded fireworks.
- **Sound.** One HeyGen catalog track at 128 bpm. Every cut sits on a beat. The kit lands on the first drop (15.0 s) and the street on the second (30.0 s).

## Measured

- `check`: no errors.
- **Loudness** of the English render: −15.1 LUFS integrated, true peak −1.1 dBTP, no clipping.
- **Stutter:**
  - The sped-up app shots juddered when the footage was 30 fps and the speeds were 1.28–1.53×.
  - The footage is now recorded at 60 fps and every speed is 1× or 1.5×, so each film frame steps two or three source frames.
  - A frame-difference scan of the model-list scroll now runs even. The remaining isolated duplicates sit on cuts.
- **Snapshots:** read the opening, every app shot, the push through the player, the street cuts, the self-host shot and the end card in both cuts. Fixes made:
  - the lockup crossed the rising window;
  - the self-host shot cut out before the end flood covered it;
  - the fireworks were too small to read.

## Not checked by anyone

- **The music was measured, not heard.** Its drops were found from the loudness curve and the beat grid.

## Weakest shot

Shot 2, "Start with your product". The whole app is small in the frame for under two seconds while the can is dropped in. It is the only framing where the UI text is not readable.

## Warnings kept on purpose

- `timeline_track_too_dense`, `nested_structure_needs_subcomposition`, `composition_file_too_large`: batch renders set only root variables, so the localised clips stay in the root composition.
- `duplicate_media_discovery_risk`: the mark appears in the opening and on the end card.
