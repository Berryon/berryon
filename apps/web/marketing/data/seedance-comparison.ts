export const seedanceComparisons = [
  {
    id: "volleyball",
    duration: 15,
    aspectRatio: "16:9",
    resolution: "720p",
    hasAudio: true,
    prompt:
      "A realistic 15-second documentary sequence at a local indoor women’s volleyball match. One rally, one blue team, consistent players and ball throughout. 0–4 seconds: wide view from behind the receiving team as an opponent jump-serves across the net. 4–8 seconds: the blue-shirted libero dives forward and receives the ball with joined forearms; the ball visibly changes direction only at contact. 8–12 seconds: the camera tracks sideways as her teammate gets under that same ball and makes an overhead set. 12–15 seconds: the outside hitter takes a three-step approach and jumps toward the set; end just before her hand strikes the ball. Natural gym lighting, squeaking shoes and distinct ball impacts, no music, no slow motion, no cuts. Keep the court lines and net stable. No extra volleyballs.",
    videos: [
      {
        model: "2.0",
        src: "https://img.berryon.art/marketing/seedance-comparison/2026-09-16/volleyball-seedance-2.0.mp4",
        poster:
          "https://img.berryon.art/marketing/seedance-comparison/2026-09-16/volleyball-seedance-2.0.jpg",
      },
      {
        model: "2.5",
        src: "https://img.berryon.art/marketing/seedance-comparison/2026-09-16/volleyball-seedance-2.5.mp4",
        poster:
          "https://img.berryon.art/marketing/seedance-comparison/2026-09-16/volleyball-seedance-2.5.jpg",
      },
    ],
  },
  {
    id: "pottery",
    duration: 15,
    aspectRatio: "16:9",
    resolution: "720p",
    hasAudio: true,
    prompt:
      "A realistic 15-second small-business documentary inside a working pottery studio. An older female ceramic artist in a linen shirt and clay-stained apron works at a spinning wheel beside a window. One continuous shot in real time. 0–6 seconds: close-up of both wet hands gently opening and raising the wall of one clay bowl; the clay deforms continuously under her fingers and remains centered on the wheel. 6–11 seconds: slowly tilt up from the same bowl to her concentrated face, keeping her hands visible at the bottom of frame. 11–15 seconds: she lifts her right forearm, wipes her forehead with the back of her wrist, then gives a small tired smile; her left hand stays beside the bowl. Preserve her face, clothing and the bowl shape throughout. Soft window light, audible wheel motor, water and room ambience, no dialogue or music.",
    videos: [
      {
        model: "2.0",
        src: "https://img.berryon.art/marketing/seedance-comparison/2026-09-16/pottery-seedance-2.0.mp4",
        poster:
          "https://img.berryon.art/marketing/seedance-comparison/2026-09-16/pottery-seedance-2.0.jpg",
      },
      {
        model: "2.5",
        src: "https://img.berryon.art/marketing/seedance-comparison/2026-09-16/pottery-seedance-2.5.mp4",
        poster:
          "https://img.berryon.art/marketing/seedance-comparison/2026-09-16/pottery-seedance-2.5.jpg",
      },
    ],
  },
] as const;
