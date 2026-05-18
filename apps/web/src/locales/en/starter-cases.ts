export const starterCases = {
  eyebrow: "Canvas starters",
  title: "Open a real project board",
  description:
    "Start from a structured infinite canvas that shows what to upload, what to generate, and how to arrange the results.",
  featured: "Featured",
  openCase: "Open {{title}} starter case",
  tags: {
    beauty: "Beauty",
    campaign: "Campaign",
    reference: "References",
    food: "Food",
    social: "Social",
    character: "Character",
    packaging: "Packaging",
    interior: "Interior",
    product: "Product",
    event: "Event",
    poster: "Poster",
    tech: "Tech",
  },
  items: {
    aurelLeaf: {
      title: "Botanical skincare campaign",
      description:
        "A fresh, elegant board for turning a product brief into hero visuals, social crops, and product detail assets.",
      projectName: "Aurel Leaf Serum Campaign Board",
      blocks: {
        brief: {
          title: "01 / Brief",
          body: "Create a launch direction for a fictional botanical serum.\n\nAudience: premium skincare buyers.\nMood: clear botanical vitality, quiet luxury, fresh morning light.\nDeliverables: hero image, vertical poster, social cover, product detail crop, and motion frame.",
        },
        references: {
          title: "02 / Reference Direction",
          body: "Collect 6-10 references here.\n\nUse: product bottle, leaf translucency, glass texture, pale green palette, fresh shadows, clean editorial beauty photography.\n\nKeep references precise. Avoid generic spa imagery.",
        },
        upload: {
          title: "Drop product image here",
          body: "Upload a product bottle, package sketch, or rough reference. Select it before generating image-to-image directions.",
        },
        directionA: {
          title: "Generate direction A",
          body: "Clinical botanical hero image.\n\nPrompt focus: clear glass bottle, pale leaves, white stone, morning light, refined freshness.",
        },
        directionB: {
          title: "Generate direction B",
          body: "Editorial beauty campaign.\n\nPrompt focus: elegant product placement, soft skin-tone light, botanical shadows, magazine crop.",
        },
        directionC: {
          title: "Generate direction C",
          body: "Transparent material study.\n\nPrompt focus: serum texture, glass refraction, dew, macro detail, premium product realism.",
        },
        directionD: {
          title: "Generate direction D",
          body: "Social cover system.\n\nPrompt focus: vertical layout, clear negative space, product + botanical accent, readable headline area.",
        },
        refinement: {
          title: "04 / Refinement Notes",
          body: "After the first batch:\n\n- Keep the freshest composition.\n- Reduce saturation if it feels commercial.\n- Use inpaint for label, background, and leaf placement.\n- Generate 2-3 crops from the winning direction.\n- Move rejected directions below instead of deleting them.",
        },
        heroResult: {
          title: "05 / Final Hero Visual",
          body: "Place the strongest hero image here.\n\nTarget: one image that could lead a campaign deck or landing page.\n\nGenerate at 4:5 or 16:9 depending on the final use.",
        },
        assetSet: {
          title: "06 / Output Set",
          body: "Arrange final assets here:\n\n- Vertical poster\n- Social square\n- Detail crop\n- Banner crop\n- Video first frame",
        },
        nextActions: {
          title: "07 / What to do on this canvas",
          body: "1. Upload or paste product references on the left.\n2. Select references and run each generation task in the middle.\n3. Drag the best outputs to the right.\n4. Refine one hero image with variations and inpaint.\n5. Export selected final assets.",
        },
      },
    },
    coffeeLaunch: {
      title: "Boutique coffee seasonal launch",
      description:
        "A warm, structured board for cafe campaigns, seasonal drinks, menu cards, and social launch assets.",
      projectName: "Boutique Coffee Seasonal Launch Board",
      blocks: {
        brief: {
          title: "01 / Brief",
          body: "Create a seasonal campaign for a fictional specialty coffee shop.\n\nMood: warm counter light, citrus pastry, roasted beans, refined local craft.\nDeliverables: hero poster, menu card, social square, packaging sticker, and motion frame.",
        },
        references: {
          title: "02 / Reference Direction",
          body: "Collect references for ceramic cups, counter light, beans, pastry, menu typography, hand-held details, and warm editorial cafe scenes.\n\nKeep it tasteful, not generic cozy.",
        },
        upload: {
          title: "Drop menu or product image here",
          body: "Upload cup, packaging, pastry, or interior references. Use them to keep the campaign grounded.",
        },
        directionA: {
          title: "Generate direction A",
          body: "Morning ritual.\n\nPrompt focus: quiet counter, ceramic cup, steam, natural light, clean seasonal mood.",
        },
        directionB: {
          title: "Generate direction B",
          body: "Citrus roast.\n\nPrompt focus: orange peel, pastry crumb, coffee texture, warm product still life.",
        },
        directionC: {
          title: "Generate direction C",
          body: "Menu editorial.\n\nPrompt focus: refined menu card, small objects, balanced typography space.",
        },
        directionD: {
          title: "Generate direction D",
          body: "Social launch poster.\n\nPrompt focus: square crop, clear focal point, subtle seasonal energy.",
        },
        refinement: {
          title: "04 / Refinement Notes",
          body: "After generation:\n\n- Keep warmth without orange overload.\n- Check whether food looks appetizing and realistic.\n- Create one horizontal and one square crop.\n- Reuse the same cup or packaging across final outputs.",
        },
        heroResult: {
          title: "05 / Final Hero Poster",
          body: "Place the strongest seasonal launch image here.\n\nIt should work as the main poster and be easy to crop for social.",
        },
        assetSet: {
          title: "06 / Output Set",
          body: "Arrange final assets here:\n\n- Hero poster\n- Menu detail\n- Social square\n- Sticker or cup label\n- Motion first frame",
        },
        nextActions: {
          title: "07 / What to do on this canvas",
          body: "1. Add product and cafe references.\n2. Generate four campaign directions.\n3. Compare warmth, appetite, and clarity.\n4. Refine the best direction into a launch set.\n5. Export poster and social crops.",
        },
      },
    },
    designerToy: {
      title: "Designer toy character launch",
      description:
        "A character-first board for consistent toy visuals, packaging concepts, expression sheets, and launch posts.",
      projectName: "Designer Toy Character Launch Board",
      blocks: {
        brief: {
          title: "01 / Brief",
          body: "Create a launch board for an original collectible toy character.\n\nMood: playful but premium, gallery edition, tactile vinyl, clean silhouette.\nDeliverables: hero visual, package mockup, expression sheet, social poster, and motion frame.",
        },
        references: {
          title: "02 / Character References",
          body: "Collect silhouette, material, expression, packaging, and display references.\n\nPrioritize consistency: same face, same proportions, same surface finish.",
        },
        upload: {
          title: "Drop sketch or character ref here",
          body: "Upload a rough sketch, toy photo, or mood reference. Use it as the anchor for every generation.",
        },
        directionA: {
          title: "Generate direction A",
          body: "Soft guardian.\n\nPrompt focus: rounded silhouette, warm expression, premium vinyl, gentle studio light.",
        },
        directionB: {
          title: "Generate direction B",
          body: "Street collectible.\n\nPrompt focus: bolder pose, sticker details, product shelf energy, clean background.",
        },
        directionC: {
          title: "Generate direction C",
          body: "Gallery edition.\n\nPrompt focus: minimal pedestal, sculptural form, restrained color, collector value.",
        },
        directionD: {
          title: "Generate direction D",
          body: "Mini mascot set.\n\nPrompt focus: expression variants, small poses, launch teaser material.",
        },
        refinement: {
          title: "04 / Refinement Notes",
          body: "After generation:\n\n- Lock the best silhouette.\n- Keep face and proportions consistent.\n- Generate package only after the character is stable.\n- Use variations for expressions, not a new character.",
        },
        heroResult: {
          title: "05 / Final Launch Hero",
          body: "Place the strongest character hero here.\n\nIt should communicate the toy's personality in one glance.",
        },
        assetSet: {
          title: "06 / Output Set",
          body: "Arrange final assets here:\n\n- Hero key visual\n- Box mockup\n- Expression sheet\n- Social poster\n- Motion first frame",
        },
        nextActions: {
          title: "07 / What to do on this canvas",
          body: "1. Add character sketches and material references.\n2. Generate silhouette directions.\n3. Pick one character language.\n4. Create packaging and expression variants.\n5. Export the launch set.",
        },
      },
    },
    interiorPlacement: {
      title: "Interior product placement",
      description:
        "A spatial board for placing furniture or home products into refined interior campaign scenes.",
      projectName: "Interior Product Placement Board",
      blocks: {
        brief: {
          title: "01 / Brief",
          body: "Create campaign scenes for a fictional home product.\n\nMood: modern living, natural light, quiet architecture, fresh plants, premium materials.\nDeliverables: hero room image, vertical ad, detail crop, carousel cover, and banner.",
        },
        references: {
          title: "02 / Material References",
          body: "Collect room references, product photos, material swatches, plant shadows, and architectural light.\n\nKeep the product visible and believable in the scene.",
        },
        upload: {
          title: "Drop product image here",
          body: "Upload the chair, lamp, table, or decor object that needs placement. Select it before generating scenes.",
        },
        directionA: {
          title: "Generate direction A",
          body: "Morning minimal.\n\nPrompt focus: bright room, simple composition, strong product visibility.",
        },
        directionB: {
          title: "Generate direction B",
          body: "Botanical lounge.\n\nPrompt focus: plants, soft shadows, relaxed premium lifestyle.",
        },
        directionC: {
          title: "Generate direction C",
          body: "Warm stone.\n\nPrompt focus: stone, linen, ceramic, neutral palette, editorial home styling.",
        },
        directionD: {
          title: "Generate direction D",
          body: "Gallery apartment.\n\nPrompt focus: art wall, sculptural furniture, quiet luxury interior.",
        },
        refinement: {
          title: "04 / Refinement Notes",
          body: "After generation:\n\n- Reject rooms where product scale feels wrong.\n- Refine shadows and floor contact.\n- Keep one hero angle and one detail crop.\n- Avoid over-styled rooms that hide the product.",
        },
        heroResult: {
          title: "05 / Final Room Hero",
          body: "Place the strongest interior scene here.\n\nIt should show product, atmosphere, and use case at once.",
        },
        assetSet: {
          title: "06 / Output Set",
          body: "Arrange final assets here:\n\n- Hero room image\n- Vertical ad\n- Product detail\n- Carousel cover\n- Banner crop",
        },
        nextActions: {
          title: "07 / What to do on this canvas",
          body: "1. Add product and room references.\n2. Generate placement directions.\n3. Compare scale, light, and product visibility.\n4. Refine winning scene.\n5. Export campaign crops.",
        },
      },
    },
    exhibitionKv: {
      title: "Exhibition key visual system",
      description:
        "A campaign board for event KVs, posters, ticket visuals, social covers, and installation-inspired graphics.",
      projectName: "Exhibition Key Visual Campaign Board",
      blocks: {
        brief: {
          title: "01 / Brief",
          body: "Create a visual system for a fictional independent exhibition.\n\nMood: gallery night, light installation, botanical sculpture, quiet energy.\nDeliverables: main KV, vertical poster, ticket, social cover, and banner crop.",
        },
        references: {
          title: "02 / Visual References",
          body: "Collect references for installation light, gallery walls, sculpture forms, poster typography, ticket systems, and social crops.\n\nKeep the visual system coherent.",
        },
        upload: {
          title: "Drop theme or artwork refs here",
          body: "Upload artwork, venue mood, installation references, or typography inspiration.",
        },
        directionA: {
          title: "Generate direction A",
          body: "Light garden.\n\nPrompt focus: luminous installation, organic forms, elegant event energy.",
        },
        directionB: {
          title: "Generate direction B",
          body: "Quiet sculpture.\n\nPrompt focus: object, shadow, gallery wall, restrained editorial mood.",
        },
        directionC: {
          title: "Generate direction C",
          body: "Night opening.\n\nPrompt focus: darker atmosphere, visitors implied, refined glow.",
        },
        directionD: {
          title: "Generate direction D",
          body: "Editorial grid.\n\nPrompt focus: structured poster system, strong crop, space for event text.",
        },
        refinement: {
          title: "04 / Refinement Notes",
          body: "After generation:\n\n- Choose one visual metaphor.\n- Keep poster hierarchy readable.\n- Produce vertical and horizontal formats.\n- Avoid making it look like a generic music event.",
        },
        heroResult: {
          title: "05 / Final Key Visual",
          body: "Place the main KV here.\n\nIt should carry the full campaign system, not only one poster.",
        },
        assetSet: {
          title: "06 / Output Set",
          body: "Arrange final assets here:\n\n- Main KV\n- Vertical poster\n- Ticket/pass\n- Social cover\n- Banner crop",
        },
        nextActions: {
          title: "07 / What to do on this canvas",
          body: "1. Add theme and visual references.\n2. Generate four KV directions.\n3. Pick one system language.\n4. Refine poster readability and crops.\n5. Export the event asset set.",
        },
      },
    },
    smartSpeaker: {
      title: "Smart speaker product campaign",
      description:
        "A tech product board for material studies, lifestyle scenes, product ads, detail crops, and launch banners.",
      projectName: "Smart Speaker Product Campaign Board",
      blocks: {
        brief: {
          title: "01 / Brief",
          body: "Create a launch campaign for a fictional minimal smart speaker.\n\nMood: calm intelligence, matte texture, sound glow, modern home and desk scenes.\nDeliverables: hero ad, vertical poster, product macro, social square, and banner.",
        },
        references: {
          title: "02 / Product References",
          body: "Collect product shape, material, desk scene, living room, sound wave light, and macro texture references.\n\nUse accents carefully so the product stays premium.",
        },
        upload: {
          title: "Drop product sketch here",
          body: "Upload product render, sketch, or shape reference. Keep it selected while generating directions.",
        },
        directionA: {
          title: "Generate direction A",
          body: "Quiet intelligence.\n\nPrompt focus: minimal product hero, matte surface, precise light.",
        },
        directionB: {
          title: "Generate direction B",
          body: "Home rhythm.\n\nPrompt focus: living scene, soft sound glow, warm daily use.",
        },
        directionC: {
          title: "Generate direction C",
          body: "Signal glow.\n\nPrompt focus: abstract sound wave, controlled blue-green light, product silhouette.",
        },
        directionD: {
          title: "Generate direction D",
          body: "Desk companion.\n\nPrompt focus: modern desk, close product scale, useful calm.",
        },
        refinement: {
          title: "04 / Refinement Notes",
          body: "After generation:\n\n- Keep the product shape consistent.\n- Avoid generic neon tech visuals.\n- Refine one macro crop and one lifestyle scene.\n- Check that the product remains the focal point.",
        },
        heroResult: {
          title: "05 / Final Hero Ad",
          body: "Place the strongest product campaign image here.\n\nIt should feel launch-ready and premium.",
        },
        assetSet: {
          title: "06 / Output Set",
          body: "Arrange final assets here:\n\n- Hero product ad\n- Vertical poster\n- Macro detail\n- Social square\n- Banner crop",
        },
        nextActions: {
          title: "07 / What to do on this canvas",
          body: "1. Add product and material references.\n2. Generate campaign directions.\n3. Compare premium feel and product clarity.\n4. Refine hero and macro crops.\n5. Export launch assets.",
        },
      },
    },
  },
};
