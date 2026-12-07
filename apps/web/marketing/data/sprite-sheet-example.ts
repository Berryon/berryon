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
  title: "Pack 8 frames into one PNG atlas.",
  outcome: "Same walk cycle, packed as a 1024 × 512 sheet you can play before export.",
  localLabel: "FREE AND LOCAL",
  localNote: "No sign-up or credits needed. Files stay on your device.",
  inputLabel: "01 / FRAMES",
  atlasLabel: "02 / PNG ATLAS",
  outputLabel: "03 / LOOP",
  gridAlt: "Finished 4 by 2 PNG sprite atlas of the same robot walk, 1024 by 512",
  previewAlt: "Those atlas frames played as a continuous walk cycle",
  caption:
    "Original, pre-drawn artwork. This packs frames you already have. It does not generate walk cycles or video.",
  specs: "1024 × 512 PNG · 256 × 256 cells · JSON x, y, width, height",
  tryLabel: "Try the 8-frame walk cycle",
  loadingLabel: "Loading walk cycle…",
  playExample: "Play example",
  pauseExample: "Pause example",
  playPreview: "Play preview",
  pausePreview: "Pause preview",
  guideTitle: "From frames to a playable atlas",
  guideIntro:
    "Keep frame order, export the PNG and the JSON coordinates, then point a frame player at the cells.",
  relatedTitle: "Prep the frames, or make a texture",
  related: [
    {
      href: "/batch-image-cropper",
      title: "Batch image cropper",
      body: "Crop a set of frames to one ratio before you pack the atlas.",
    },
    {
      href: "/image-tools",
      title: "Image tools",
      body: "Resize, convert, and split other files in the browser.",
    },
    {
      href: "/normal-map-generator",
      title: "Normal map generator",
      body: "Turn a texture you already have into a local PNG normal map.",
    },
  ],
  steps: [
    {
      title: "1. Pack the example",
      body: "Try the robot frames above. Use Grid, 4 columns and 0 padding. Keep the 01–08 order: you will get a 1024 × 512 PNG with eight 256 × 256 cells.",
    },
    {
      title: "2. Download the PNG",
      body: "Save berryon-sprite-sheet.png in your Phaser project's public assets folder. The JSON download is an optional coordinate reference. Phaser does not load it as an atlas preset.",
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
