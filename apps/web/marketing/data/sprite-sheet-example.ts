// Browser utility pages currently ship English-only content (see lib/i18n.ts).
export const spriteSheetExample = {
  frames: Array.from(
    { length: 8 },
    (_, index) =>
      `/sprite-sheet-maker/robot-walk/robot-walk-${String(index + 1).padStart(2, "0")}.webp`,
  ),
  grid: "/sprite-sheet-maker/robot-walk/robot-walk-grid.webp",
  strip: "/sprite-sheet-maker/robot-walk/robot-walk-strip.webp",
  size: 256,
  columns: 4,
  padding: 0,
  fps: 8,
  title: "Eight frames. One walk cycle.",
  localLabel: "LOCAL FIRST",
  localNote: "No sign-up · no credits · files stay on your device",
  inputLabel: "01 / PACK THE FRAMES",
  outputLabel: "02 / PLAY THE LOOP",
  gridAlt:
    "Eight ordered frames of an original robot walking right, arranged in a four-column grid",
  previewAlt: "The same robot frames played as a continuous walk cycle",
  caption:
    "Original, pre-drawn artwork. This tool packs your frames; it does not generate motion with AI.",
  specs: "256 × 256 per frame · transparent background · 8 FPS",
  tryLabel: "Try the 8-frame walk cycle",
  loadingLabel: "Loading walk cycle…",
  playExample: "Play example",
  pauseExample: "Pause example",
  playPreview: "Play preview",
  pausePreview: "Pause preview",
  guideTitle: "From PNG to a playable sprite",
  guideIntro:
    "A sprite sheet packer arranges existing frames. Keep their order, export the grid, then tell your game engine how to slice it.",
  steps: [
    {
      title: "1. Pack the example",
      body: "Try the robot frames above. Use Grid, 4 columns and 0 padding. Keep the 01–08 order: you will get a 1024 × 512 PNG with eight 256 × 256 cells.",
    },
    {
      title: "2. Download the PNG",
      body: "Save berryon-sprite-sheet.png in your Phaser project's public assets folder. The JSON download is an optional coordinate reference, not a Phaser atlas preset.",
    },
    {
      title: "3. Play frames 0–7",
      body: "In a Phaser 3 Scene, load the PNG as a sprite sheet and loop its frame numbers at 8 FPS. The example below needs no JSON conversion.",
    },
  ],
  code: `function preload() {
  this.load.spritesheet('robot', 'assets/berryon-sprite-sheet.png', {
    frameWidth: 256, frameHeight: 256, margin: 0, spacing: 0,
  });
}

function create() {
  this.anims.create({
    key: 'walk',
    frames: this.anims.generateFrameNumbers('robot', { start: 0, end: 7 }),
    frameRate: 8, repeat: -1,
  });
  this.add.sprite(160, 160, 'robot').play('walk');
}`,
  caveat:
    "Using your own frames? Use the exported JSON's cellWidth, cellHeight and padding for frameWidth, frameHeight and spacing. Keep margin at 0 and end at frame count − 1. The packer centers smaller images in the largest cell; it does not trim or rotate them.",
  docsLabel: "Phaser's official sprite-sheet tutorial",
  docsUrl: "https://docs.phaser.io/phaser/getting-started/making-your-first-phaser-game",
};
