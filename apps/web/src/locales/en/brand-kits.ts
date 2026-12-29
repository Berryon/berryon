export const brandKits = {
  page: {
    eyebrow: "Brand system",
    title: "Brand Kits",
    description:
      "Manage the colors, typography, references, and guidance your projects create with.",
    create: "New Brand Kit",
    loading: "Loading Brand Kits...",
    loadError: "Brand Kits could not be loaded.",
    retry: "Try again",
    emptyTitle: "Create your first Brand Kit",
    emptyDescription: "Upload an existing brand manual or start with a simple form.",
    emptyFormDescription: "Start with a simple form.",
  },
  example: {
    badge: "Complete example",
    heading: "Start by exploring a complete Brand Kit",
    subheading:
      "Open it to see a logo, palette, typeface, visual guidance, and references. Nothing is saved until you choose to save it.",
    description:
      "A fictional independent art bookstore and publisher with one identity across covers, exhibitions, and member materials.",
    open: "Open the ORBITA BOOKS example Brand Kit",
    content: {
      positioning:
        "An independent neighborhood art bookstore and small publisher curating books on design, architecture, and photography alongside exhibitions and author events.",
      audience:
        "Designers, artists, students, and urban readers who follow visual culture and independent publishing.",
      styleSummary:
        "Make the brand feel like a quiet contemporary museum bookshop through grid-based typography, editorial photography, and gallery-like arrangements. Build the system with graphite and warm ivory, reserving cobalt, berry, and soft coral for book covers, event numbers, and wayfinding accents. Emphasize paper, embossing, book spines, translucent acrylic, and satin metal with generous negative space. Avoid cheap gradients, excessive glow, cyberpunk imagery, and crowded compositions.",
      logoNote:
        "Bookstore mark: a two-tone circular ring suggesting pages, orbit, and the continuous movement of reading.",
      referenceNote:
        "Brand applications: limited-edition slipcases, art-book covers, exhibition posters, membership cards, and event materials share the same emblem, palette, and material language.",
      tone: {
        precise: "Thoughtful",
        quiet: "Restrained",
        confident: "Curious",
      },
    },
  },
  card: {
    menu: "Open actions for {{name}}",
    edit: "Edit",
    delete: "Delete",
    projectCount: "Used by {{count}} project",
    projectCount_other: "Used by {{count}} projects",
    noFont: "No primary font",
    updated: "Updated {{date}}",
  },
  delete: {
    title: "Delete “{{name}}”?",
    description:
      "It is used by {{count}} project. Deleting it will stop those projects from using the Brand Kit. Existing canvas content will not change.",
    description_other:
      "It is used by {{count}} projects. Deleting it will stop those projects from using the Brand Kit. Existing canvas content will not change.",
    cancel: "Cancel",
    confirm: "Delete and stop using",
  },
  editor: {
    back: "Back to Brand Kits",
    createEyebrow: "New Brand Kit",
    editEyebrow: "Edit Brand Kit",
    createTitle: "Create a Brand Kit",
    editTitle: "Edit {{name}}",
    createDescription: "Upload a brand manual or fill in the same structured fields manually.",
    createFormDescription: "Fill in your brand details once and reuse them.",
    exampleEyebrow: "Example Brand Kit",
    exampleTitle: "{{name}} Brand Kit",
    exampleDescription:
      "This is a complete, editable example. Explore its structure, then customize and save it as your own Brand Kit.",
    exampleSave: "Create from this example",
    editDescription: "Changes apply to every project using this Brand Kit.",
    cancel: "Cancel",
    save: "Save Brand Kit",
    saving: "Saving...",
    loading: "Loading Brand Kit...",
    loadError: "This Brand Kit could not be loaded.",
    invalid: "Add a brand name and check that all colors are valid.",
    saveFailed: "The Brand Kit could not be saved.",
    bindFailed: "The Brand Kit was saved, but it could not be applied to this project.",
  },
  manual: {
    title: "Start from a brand manual",
    description:
      "Upload a PDF to extract its name, colors, and design guidance. Review everything before saving.",
    upload: "Choose PDF",
    replace: "Choose another PDF",
    parsing: "Reading brand manual...",
    orManual: "Or fill in the form manually",
    preview: "Extracted draft",
    noBrandName: "Brand name not found",
    noColors: "No colors found",
    warnings: "Review notes",
    apply: "Apply to form",
    discard: "Discard",
    ready: "Brand manual is ready to review",
    applied: "Extracted details applied",
    parseFailed: "The brand manual could not be parsed.",
  },
  toast: {
    created: "Brand Kit created",
    updated: "Brand Kit saved",
    deleted: "Brand Kit deleted",
    deleteFailed: "Brand Kit deletion failed",
  },
} as const;
