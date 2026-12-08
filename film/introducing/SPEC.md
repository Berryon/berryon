# SPEC: Introducing Berryon (storyline A, "The result first")

GOAL:    a designer leaves knowing that one brief to Berryon's Agent turns one product photo into a
         whole launch kit on one canvas, and that they can run it on their own server.
OUTPUT:  HyperFrames, 1920 × 1080, 30 fps; two renders (en, zh-CN) from one project via variables.
TIME:    43.4 s × 30 = 1302 frames. Music bed ~110 bpm (16.4 frames a beat) once a track is chosen.

LOOK:    ground: brand yellow #FDF69B (the app's primary, hsl 56 96% 80%), flat, no texture.
         ink: #131316 (the app's background). Accent: none beyond ink-on-yellow; the app's own
         yellow buttons inside the footage are the only other yellow.
         display: Inter 900, 76 px (7% of 1080), tracking -2.5%, one line, no trailing period;
         zh: Noto Sans SC 900, 76 px, tracking 0. Quiet lines: Inter 700, 34 px.
         medium: the real Berryon app recorded at 2× (2880 × 1800 footage of a 1440 × 900 window).
         The window: radius 20 px, drop shadow 0 40 px 70 px rgba(19,19,22,0.28); never tilted.
         The self-host world: ground #131316, ink #FDF69B, JetBrains Mono 700 40 px.
OBJECTS: the app window (real footage, all its real chrome: Agent panel, rail, navigation bar);
         the MONO launch film (the real Seedance output, played full frame); the Berryon mark
         (assets/logo.png, the brand's own file); the self-host command from the README.
MOTION:  enter/arrive: expo.out 0.5 s; camera and window morphs: power2.inOut 0.5 s (15 frames)
         with render-time motion blur; exits: power3.in 0.25 s; titles: per-word blur 6 px → 0
         and opacity 0 → 1 in 0.13 s, 0.067 s apart, no translate; title exit: blur-out 0.2 s.
         Landed titles hold dead still. Footage speed: proof shots 1.25–1.6×, payoff at 1×.
         Cursor: the app's own scripted cursor at 2.2× (≈ 48 px at 1080), clicks cause the UI.
SHOTS:   (f = frame; window box in frame px; focus/zoom in app css px)
  1  f0–90     Hook: the MONO launch film full frame (from 2.0 s in). "Made from one product
               photo" per word at 0.4 s, lower left 96 px margin, white ink. Holds to 2.7 s.
  2  f90–180   Pull back: the full-frame film shrinks onto the board's video card (0.9 s,
               power2.inOut) while the app (footage 46.0 s →) blurs in around it; hold the whole
               board. "All of it, on one canvas" above the window.
  3  f180–240  Reveal: whip (0.25 s horizontal smear) to yellow; the mark lands with a spring
               (damping 0.75), "Berryon" wipes in beside it. 9% of frame height.
  4  f240–318  Drop: window establishes (box 288,200 1344×840); footage 0.2 → 2.8 s at 1×; the
               photo is dragged in. "Start with one product photo" above.
  5  f318–402  Models: window morphs to the Agent panel's lower half at 1.7×; footage 3.7 → 7.3
               s at 1.25×. "Pick the models" left.
  6  f402–480  Brief: same framing; footage 7.4 → 10.5 s at 1.4×, the send click. "Brief the
               Agent once" left.
  7  f480–600  Three models: window morphs to the canvas at 1.3×; footage 10.6 → 16.4 s at 1.5×.
               "Three models, side by side" left.
  8  f600–660  Keep one: punch-in on the picked tile at 1.8×; footage 17.2 → 19.0 s at 1×.
               "Keep the cleanest one" left.
  9  f660–780  Kit: back to the whole window; footage 22.4 → 28.6 s at 1.6×. "The whole launch
               kit" above.
  10 f780–900  Layers: canvas punch-in on the scene and its layers at 1.6×; footage 30.4 → 35.4 s
               at 1.25×, the espresso layer is dragged out. "Every layer comes apart" left.
  11 f900–1008 Film: canvas on the video card; footage 37.6 → 43.0 s at 1.5×, play pressed.
               "Then it moves" left.
  12 f1008–1092 Return: the whole window; footage 43.0 → 45.8 s at 1×, the board pulls back and
               everything is selected. No title: the board is the payoff.
  13 f1092–1182 Self-host: colour flood yellow → #131316 in 0.4 s; "Runs on your own server"
               and the README command typed in mono at 22 chars a second.
  14 f1182–1302 End card: flood back to yellow; the mark lands, "Berryon" wipes in, "The
               open-source Lovart alternative" below, then `github.com/Berryon/berryon` in an
               ink button, holding 2.5 s.

BANNED:  product UI tilted in 3D; every element fading and sliding up; a cream or off-white
         paper ground with serif display and italic accents (the first cut's look); click
         rings; a dark void with small UI floating in it; the logo docked in a corner; typing
         into a prompt as the opener; titles that drift after landing; pill chips; glow;
         crossfades between worlds; the window cropped in its establishing shots.
QA:      f0 (thumbnail not black, film visible); f150 (whole board readable, window uncropped);
         f210 (mark and wordmark); f300 (window whole, photo landing); f360 (panel text ≥ 26 px);
         f540 (three tiles readable); f630 (picked tile sharp at 1.8×); f840 (layers visible);
         f960 (video playing in its card); f1060 (whole board, selection); f1140 (command
         legible); f1290 (end card complete).
