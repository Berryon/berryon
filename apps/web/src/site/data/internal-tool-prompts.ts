import { MARKETING_LOCALES, type MarketingLocale } from "../lib/i18n";
import { bigHeadPhotoSlug, getBigHeadPhotoPreset } from "./big-head-photo";
import { designStyleSlugs } from "./design-style-tools";
import { futureArtSlug, getFutureArtPreset } from "./future-art";
import { photoArtSlugs } from "./photo-art-tools";
import { getRetroPosterPreset, retroPosterSlug } from "./retro-geometric-poster";
import { type MarketingPrompt, promptSchema } from "./schemas";

const ageFilterPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Describe the age change",
    description: "Edit the instruction freely to choose a younger or older adult appearance.",
    prompt:
      "Make this adult look about 60 years old. Keep the same recognizable person, expression, pose, clothes, framing, and background; change only natural age-related facial details and hair.",
  },
  "zh-CN": {
    title: "描述年龄变化",
    description: "自由修改下方文字，选择成年人更年轻或年长的样子。",
    prompt:
      "让这位成年人看起来约 60 岁。保留同一个人可辨认的五官、表情、姿势、衣服、构图和背景；只自然改变与年龄有关的面部细节和头发。",
  },
  ja: {
    title: "年齢の変化を記述",
    description: "下の文を自由に編集し、大人を若くまたは年上に見せる方向を指定できます。",
    prompt:
      "この大人を約60歳に見せてください。同一人物と分かる顔立ち、表情、姿勢、服、構図、背景を保ち、年齢に伴う顔の細部と髪だけを自然に変えてください。",
  },
  ko: {
    title: "나이 변화 설명",
    description: "아래 문구를 자유롭게 수정해 더 젊거나 나이 든 성인의 모습을 지정하세요.",
    prompt:
      "이 성인이 약 60세처럼 보이게 해 주세요. 알아볼 수 있는 얼굴, 표정, 자세, 옷, 구도, 배경은 유지하고 나이와 관련된 얼굴 세부와 머리카락만 자연스럽게 바꿔 주세요.",
  },
};

const baldFilterPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Preview a bald look",
    description: "Edit the instruction to choose a smooth bald head or a very short stubble.",
    prompt:
      "Remove all scalp hair and show a natural bald head. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hair on the scalp. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.",
  },
  "zh-CN": {
    title: "预览光头造型",
    description: "修改下方文字，选择光滑光头或极短发茬。",
    prompt:
      "去掉这位成年人头皮上的全部头发，呈现自然的光头。保留同一个人可辨认的五官、表情、姿势、衣服、构图、光线和背景；只改变头皮上的头发。不要添加文字、logo、纹身、首饰或眼镜。写实摄影，保持同一机位和自然皮肤质感，不要美化。",
  },
  ja: {
    title: "ボウズのプレビュー",
    description: "下の文を編集し、滑らかなボウズまたはごく短い刈り込みを指定できます。",
    prompt:
      "この大人の頭皮の髪をすべて取り除き、自然なボウズにしてください。同一人物と分かる顔立ち、表情、姿勢、服、構図、光、背景を保ち、頭皮の髪だけを変えてください。文字、ロゴ、入れ墨、装飾品、眼鏡を追加しないでください。写実的な写真、同じカメラ角度、自然な肌の質感、美化なし。",
  },
  ko: {
    title: "대머리 미리보기",
    description: "아래 문구를 수정해 매끈한 대머리 또는 아주 짧은 잔머리를 선택하세요.",
    prompt:
      "이 성인의 두피 머리카락을 모두 제거하고 자연스러운 대머리로 보여 주세요. 알아볼 수 있는 얼굴, 표정, 자세, 옷, 구도, 조명, 배경은 유지하고 두피의 머리카락만 바꿔 주세요. 글자, 로고, 문신, 장신구, 안경을 추가하지 마세요. 사실적인 사진, 같은 카메라 각도, 자연스러운 피부 질감, 미화 없음.",
  },
};

const buzzCutFilterPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Preview a buzz cut",
    description: "Edit the instruction to choose a 3–5 mm buzz, crew cut, fade, or texture.",
    prompt:
      "Give this adult a very short 3 mm buzz cut with clippers all over, visible scalp through the even stubble, and a natural hairline. Keep the same recognizable adult, face, expression, pose, clothes, framing, lighting, and background; change only the hairstyle. Do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.",
  },
  "zh-CN": {
    title: "预览寸头",
    description: "修改下方文字，选择 3–5 毫米寸头、圆寸、渐变或纹理。",
    prompt:
      "给这位成年人一个约 3 毫米、贴头皮的短寸头，推剪均匀，发茬间能看到头皮，发际线自然。保留同一个人可辨认的五官、表情、姿势、衣服、构图、光线和背景；只改变发型。不要添加文字、logo、纹身、首饰或眼镜。写实摄影，保持同一机位和自然皮肤质感，不要美化。",
  },
  ja: {
    title: "バズカットのプレビュー",
    description: "下の文を編集し、3〜5mmのバズ、クルーカット、フェード、テクスチャを指定できます。",
    prompt:
      "この大人に、自然な生え際の約3mmのごく短いバズカットをしてください。バリカンで均一に刈り、短い毛の間から頭皮が見えるようにします。同一人物と分かる顔立ち、表情、姿勢、服、構図、光、背景を保ち、髪型だけを変えてください。文字、ロゴ、入れ墨、装飾品、眼鏡を追加しないでください。写実的な写真、同じカメラ角度、自然な肌の質感、美化なし。",
  },
  ko: {
    title: "버즈컷 미리보기",
    description: "아래 문구를 수정해 3–5mm 버즈, 크루컷, 페이드, 텍스처를 선택하세요.",
    prompt:
      "이 성인에게 자연스러운 헤어라인의 약 3mm 매우 짧은 버즈컷을 해 주세요. 바리캉으로 균일하게 밀고, 짧은 머리 사이로 두피가 보이게 해 주세요. 알아볼 수 있는 얼굴, 표정, 자세, 옷, 구도, 조명, 배경은 유지하고 헤어스타일만 바꿔 주세요. 글자, 로고, 문신, 장신구, 안경을 추가하지 마세요. 사실적인 사진, 같은 카메라 각도, 자연스러운 피부 질감, 미화 없음.",
  },
};

const hairColorPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Try a new hair color",
    description:
      "Edit the instruction to name any shade: ash brown, copper, icy blonde, or cherry red.",
    prompt:
      "Recolor only the hair to a cool ash brown. Keep the same recognizable adult, face, expression, skin tone, pose, clothes, framing, lighting, and background; keep the haircut, length, volume, and parting exactly as they are. Change only the hair pigment, adding strand-level highlights and shadow depth so the new color reads as real hair rather than a flat fill. Do not recolor the scalp, eyebrows, eyelashes, or skin; do not add text, logos, tattoos, jewelry, or glasses. Photorealistic, same camera angle, natural skin texture, no beautification.",
  },
  "zh-CN": {
    title: "试一个新发色",
    description: "修改下方文字，换上任意色号：冷灰棕、铜色、雾金或樱桃红。",
    prompt:
      "只把头发颜色改成冷灰棕。保留同一个人可辨认的五官、表情、肤色、姿势、衣服、构图、光线和背景；发型、长度、发量和分缝保持完全不变。只改变发色，加入发丝级高光和暗部层次，让新颜色看起来像真实头发，而不是平涂。不要给头皮、眉毛、睫毛或皮肤上色；不要添加文字、logo、纹身、首饰或眼镜。写实摄影，保持同一机位和自然皮肤质感，不要美化。",
  },
  ja: {
    title: "新しい髪色を試す",
    description:
      "下の文を編集し、アッシュブラウン、カッパー、アイシーブロンド、チェリーレッドなどを指定できます。",
    prompt:
      "髪の色だけをクールなアッシュブラウンに変えてください。同一人物と分かる顔立ち、表情、肌の色、姿勢、服、構図、光、背景を保ち、髪型、長さ、ボリューム、分け目はまったく変えないでください。髪の色素だけを変え、毛束レベルのハイライトと陰影を加えて、平面的な塗りではなく本物の髪に見えるようにしてください。頭皮、眉毛、まつげ、肌は着色しないでください。文字、ロゴ、入れ墨、装飾品、眼鏡を追加しないでください。写実的な写真、同じカメラ角度、自然な肌の質感、美化なし。",
  },
  ko: {
    title: "새 머리색 시험하기",
    description:
      "아래 문구를 수정해 애쉬 브라운, 코퍼, 아이시 블론드, 체리 레드 등 원하는 색을 지정하세요.",
    prompt:
      "머리카락 색만 쿨한 애쉬 브라운으로 바꿔 주세요. 알아볼 수 있는 얼굴, 표정, 피부톤, 자세, 옷, 구도, 조명, 배경은 유지하고 헤어스타일, 길이, 볼륨, 가르마는 그대로 두세요. 모발 색소만 바꾸고 가닥 단위의 하이라이트와 음영을 더해 평면적인 채우기가 아닌 실제 머리카락처럼 보이게 하세요. 두피, 눈썹, 속눈썹, 피부는 착색하지 마세요. 글자, 로고, 문신, 장신구, 안경을 추가하지 마세요. 사실적인 사진, 같은 카메라 각도, 자연스러운 피부 질감, 미화 없음.",
  },
};

const productPhotographyPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Choose your studio or lifestyle set",
    description:
      "Keep the default clean studio instruction or edit the surface, lighting, and mood while keeping the product locked.",
    prompt:
      "Place the exact same physical product in a clean commercial e-commerce studio photograph: soft architectural daylight on a warm neutral stone or matte light-grey cyclorama surface, realistic grounded contact shadow, subtle bounce fill, and crisp depth of field. Strictly preserve the exact silhouette, proportions, materials, cap geometry, colors, logo, and every printed word on the label with zero spelling changes. Remove household clutter and messy backgrounds. No added text or watermarks.",
  },
  "zh-CN": {
    title: "指定棚拍白底或生活场景",
    description:
      "可直接使用默认电商棚拍指令，或自由修改台面材质、光线方向和氛围，同时保持商品原貌。",
    prompt:
      "将图中的同一件实体商品置入干净的商业电商棚拍画面：柔和自然建筑光，温润浅灰或洞石台面，真实接地阴影与细腻补光。严格保留商品的外形轮廓、比例、材质、瓶盖结构、配色、品牌标识以及包装上的全部印刷文字和数字，不要拼写错乱或额外添加文字。去除居家杂物与凌乱背景，不要水印。",
  },
  ja: {
    title: "スタジオまたはシーンを指定",
    description: "デフォルトのECスタジオ指示のまま使うか、背景素材や光を自由に編集してください。",
    prompt:
      "アップロードした商品そのものを清潔なECスタジオ写真に配置してください。柔らかな自然光、ニュートラルな石材またはライトグレー背景、自然な接地影。商品の形状、比率、素材、キャップ構造、色、ロゴ、ラベルの文字や数字を正確に維持し、余計な背景や雑物を除いてください。",
  },
  ko: {
    title: "스튜디오 또는 연출 배경 지정",
    description: "기본 스튜디오 지시를 그대로 쓰거나 표면 재질과 조명을 자유롭게 수정하세요.",
    prompt:
      "업로드한 실물 상품을 깔끔한 커머스 스튜디오 사진으로 배치하세요. 부드러운 자연광, 중성 톤 스톤 또는 라이트 그레이 배경, 자연스러운 바닥 그림자. 상품의 실루엣, 비율, 재질, 뚜껑 구조, 색상, 로고와 라벨의 모든 글자 및 숫자를 그대로 유지하고 주변 잡동사니를 제거하세요.",
  },
};

const photoRestorationPromptCopy: Record<
  MarketingLocale,
  Pick<MarketingPrompt, "title" | "description" | "prompt">
> = {
  en: {
    title: "Repair wear while keeping the real face",
    description:
      "Default instruction cleans creases, scratches, blur, and fade. Edit it if you prefer black-and-white tones.",
    prompt:
      "Cleanly restore physical wear on this old photograph: remove creases, fold lines, dust specks, white scratches, stains, yellow or magenta fading, and mild softness. Strictly preserve the exact recognizable people, facial features, age, expression, hair, clothing, pose, background, and original crop. Keep natural photographic skin texture and period-authentic tones; no plastic smoothing, no beautification, no invented features, no text or borders.",
  },
  "zh-CN": {
    title: "修复折痕划痕并保留真实面貌",
    description:
      "默认指令会自动修复折痕、划痕、模糊与偏色；如需保留黑白胶片质感可直接修改下方文字。",
    prompt:
      "清晰修复这张老照片的物理损伤：去除折痕、白点划痕、灰尘斑点、泛黄或洋红褪色以及轻微模糊。严格保留原有可辨认的人物、五官特征、年龄、神态、发型、衣物、姿势、背景与裁切构图。保持自然的摄影皮肤纹理与年代感色调，不要过度磨皮、不要美化换脸、不要添加文字或边框。",
  },
  ja: {
    title: "元の顔立ちを守りながら写真を修復",
    description:
      "折り目・傷・色あせを修復します。白黒のまま保ちたい場合は下の文を編集してください。",
    prompt:
      "この古い写真の折り目、白い傷、ホコリ、シミ、黄ばみや退色、軽いボケを自然に修復してください。人物の顔立ち、年齢、表情、髪型、服装、姿勢、背景、構図を正確に保ち、自然な写真の質感を維持します。過度な美化や顔の作り替え、文字や枠の追加は行わないでください。",
  },
  ko: {
    title: "원래 얼굴을 유지하며 손상 복원",
    description: "접힘, 긁힘, 흐림, 색 바램을 복원합니다. 흑백 톤을 유지하려면 문구를 수정하세요.",
    prompt:
      "이 오래된 사진의 접힘 자국, 하얀 긁힘, 먼지, 얼룩, 변색과 약한 흐림을 자연스럽게 복원하세요. 인물의 얼굴 특징, 나이, 표정, 머리, 옷, 자세, 배경과 구도를 정확히 유지하고 자연스러운 사진 질감을 살립니다. 과도한 보정이나 얼굴 변경, 글자나 테두리 추가는 하지 마세요.",
  },
};

const designStylePromptMeta: Record<
  (typeof designStyleSlugs)[number],
  { slug: string; title: string; description: string; thumbnail: string }
> = {
  "ai-dreamcore-generator": {
    slug: "photo-to-dreamcore",
    title: "dreamcore",
    description: "Transform one photo into dreamcore style.",
    thumbnail: "/design-tools/dreamcore-film-flower-field-result.webp",
  },
  "ai-fauvism-generator": {
    slug: "photo-to-fauvism",
    title: "fauvism",
    description: "Transform one photo into fauvism style.",
    thumbnail: "/design-tools/fauvism-result.webp",
  },
  "ai-christmas-photo": {
    slug: "photo-to-christmas",
    title: "Christmas portrait",
    description: "Turn one photo into a warm Christmas portrait with the same face.",
    thumbnail: "/design-tools/christmas-result.webp",
  },
  "ai-candy-cane-photo": {
    slug: "photo-to-candy-cane",
    title: "Candy cane portrait",
    description: "Turn one photo into a glam candy cane Christmas studio portrait.",
    thumbnail: "/design-tools/candy-cane-result.webp",
  },
};

const rawInternalToolPrompts = {
  "ai-age-filter": [
    {
      slug: "age-edit-portrait",
      title: ageFilterPromptCopy.en.title,
      description: ageFilterPromptCopy.en.description,
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/ai-age-filter/portrait-older.webp",
      prompt: ageFilterPromptCopy.en.prompt,
      suggestedParams: { aspectRatio: "auto", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "bald-filter": [
    {
      slug: "bald-filter-portrait",
      title: baldFilterPromptCopy.en.title,
      description: baldFilterPromptCopy.en.description,
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/bald-filter/result-01.webp",
      prompt: baldFilterPromptCopy.en.prompt,
      suggestedParams: { aspectRatio: "auto", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "buzz-cut-filter": [
    {
      slug: "buzz-cut-filter-portrait",
      title: buzzCutFilterPromptCopy.en.title,
      description: buzzCutFilterPromptCopy.en.description,
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/buzz-cut-filter/result-01.webp",
      prompt: buzzCutFilterPromptCopy.en.prompt,
      suggestedParams: { aspectRatio: "auto", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-hair-color-changer": [
    {
      slug: "hair-color-portrait",
      title: hairColorPromptCopy.en.title,
      description: hairColorPromptCopy.en.description,
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/ai-hair-color-changer/result-01.webp",
      prompt: hairColorPromptCopy.en.prompt,
      suggestedParams: { aspectRatio: "auto", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-product-photography": [
    {
      slug: "product-photography-studio",
      title: productPhotographyPromptCopy.en.title,
      description: productPhotographyPromptCopy.en.description,
      mediaType: "image",
      category: ["product-photography"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/ai-product-photography/result-01.webp",
      prompt: productPhotographyPromptCopy.en.prompt,
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "photo-restoration": [
    {
      slug: "photo-restoration-repair",
      title: photoRestorationPromptCopy.en.title,
      description: photoRestorationPromptCopy.en.description,
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/photo-restoration/result-01.webp",
      prompt: photoRestorationPromptCopy.en.prompt,
      suggestedParams: { aspectRatio: "auto", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  ...Object.fromEntries(
    photoArtSlugs.map((slug) => [
      slug,
      [
        {
          slug,
          title: slug,
          description: "Transform your photo into a painted image.",
          mediaType: "image",
          category: ["ad-creative"],
          recommendedModel: "gpt-image-2.6-flare",
          compatibleModels: ["gpt-image-2.6-flare"],
          thumbnail: `/${slug}/example-1.webp`,
          prompt: "",
          suggestedParams: { aspectRatio: "auto", outputs: 1 },
          aspectRatio: "3 / 2",
          featured: false,
        } satisfies MarketingPrompt,
      ],
    ]),
  ),
  ...Object.fromEntries(
    designStyleSlugs.map((slug) => {
      const meta = designStylePromptMeta[slug];
      return [
        slug,
        [
          {
            slug: meta.slug,
            title: meta.title,
            description: meta.description,
            mediaType: "image",
            category: ["ad-creative"],
            recommendedModel: "gpt-image-2.6-flare",
            compatibleModels: ["gpt-image-2.6-flare"],
            thumbnail: meta.thumbnail,
            prompt: "",
            suggestedParams: { aspectRatio: "auto", outputs: 1 },
            aspectRatio: "4 / 5",
            featured: false,
          } satisfies MarketingPrompt,
        ],
      ];
    }),
  ),
  "ai-watermark-remover": [
    {
      slug: "automatic-watermark-cleanup",
      title: "Automatic watermark cleanup",
      description:
        "Detect and remove removable watermarks from an image the user owns or has permission to edit.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/ai-watermark-remover/sneaker-proof-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:3", outputs: 1 },
      aspectRatio: "4 / 3",
      featured: false,
    },
  ],
  "cut-paper-collage-maker": [
    {
      slug: "photo-to-minimalist-cut-paper-collage",
      title: "Minimalist cut paper collage",
      description:
        "Reduce one photo to a few recognizable paper shapes, dry-brush marks, and calm negative space.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/style-collection/collage-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-vintage-poster-maker": [
    {
      slug: "photo-to-vintage-poster",
      title: "Vintage print poster",
      description: "Turn one photo into a tactile mid-century print poster.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/style-collection/vintage-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-80s-style": [
    {
      slug: "photo-to-80s-style",
      title: "1980s studio portrait",
      description: "Turn one photo into a soft-focus 1980s studio portrait of the same people.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/80s-style/portrait-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "auto", outputs: 1 },
      aspectRatio: "auto",
      featured: false,
    },
  ],
  "ai-risograph-generator": [
    {
      slug: "photo-to-risograph",
      title: "Risograph print",
      description: "Turn one photo into a fluorescent risograph print with offset spot inks.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/risograph/watermelon-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-cyanotype-generator": [
    {
      slug: "photo-to-cyanotype",
      title: "Cyanotype photogram",
      description: "Turn one photo into a Prussian-blue cyanotype photogram on textured paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/cyanotype/lace-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-stipple-generator": [
    {
      slug: "photo-to-stipple",
      title: "Ink stipple drawing",
      description: "Turn one photo into classical ink stipple / pointillism on paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/stipple/portrait-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-woodcut-generator": [
    {
      slug: "photo-to-woodcut",
      title: "Woodcut relief print",
      description: "Turn one photo into a classical woodcut / relief print on cream paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/woodcut/lighthouse-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-etching-generator": [
    {
      slug: "photo-to-etching",
      title: "Intaglio etching print",
      description:
        "Turn one photo into a classical intaglio / copper-plate etching on cream paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/etching/owl-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-linocut-generator": [
    {
      slug: "photo-to-linocut",
      title: "Linoleum block print",
      description: "Turn one photo into a classical linocut / linoleum block print on cream paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/linocut/fox-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-silkscreen-generator": [
    {
      slug: "photo-to-silkscreen",
      title: "Silkscreen print",
      description:
        "Turn one photo into a classical silkscreen / screen-print on cream or poster paper.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/silkscreen/guitar-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "photo-to-anime": [
    {
      slug: "photo-to-anime-redraw",
      title: "Photo to anime",
      description: "Turn one portrait into a polished anime frame.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/style-collection/anime-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "photo-to-comic": [
    {
      slug: "photo-to-western-comic",
      title: "Photo to Western comic",
      description: "Turn one portrait into inked Western comic art.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/style-collection/comic-after.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
  "ai-claymation-filter": [
    {
      slug: "photo-to-claymation",
      title: "Photo to claymation",
      description: "Turn a person, pet, or still life into a handmade stop-motion clay scene.",
      mediaType: "image",
      category: ["ad-creative"],
      recommendedModel: "gpt-image-2.6-flare",
      compatibleModels: ["gpt-image-2.6-flare"],
      thumbnail: "/cartoon-styles/clay-pet.webp",
      prompt: "",
      suggestedParams: { aspectRatio: "4:5", outputs: 1 },
      aspectRatio: "4 / 5",
      featured: false,
    },
  ],
} satisfies Record<string, MarketingPrompt[]>;

const fixedStyleToolSlugs = new Set([
  retroPosterSlug,
  bigHeadPhotoSlug,
  ...photoArtSlugs,
  ...designStyleSlugs,
  "ai-vintage-poster-maker",
  "ai-80s-style",
  "ai-risograph-generator",
  "ai-cyanotype-generator",
  "ai-stipple-generator",
  "ai-woodcut-generator",
  "ai-etching-generator",
  "ai-linocut-generator",
  "ai-silkscreen-generator",
  "cut-paper-collage-maker",
  "photo-to-anime",
  "photo-to-comic",
  "ai-claymation-filter",
]);

const internalToolPrompts = Object.fromEntries(
  Object.entries(rawInternalToolPrompts).map(([toolSlug, prompts]) => [
    toolSlug,
    promptSchema.array().parse(prompts),
  ]),
) as Record<string, MarketingPrompt[]>;

const localizedAgeFilterPrompts = Object.fromEntries(
  MARKETING_LOCALES.map((locale) => [
    locale,
    internalToolPrompts["ai-age-filter"].map((prompt) => ({
      ...prompt,
      ...ageFilterPromptCopy[locale],
    })),
  ]),
) as Record<MarketingLocale, MarketingPrompt[]>;

const localizedBaldFilterPrompts = Object.fromEntries(
  MARKETING_LOCALES.map((locale) => [
    locale,
    internalToolPrompts["bald-filter"].map((prompt) => ({
      ...prompt,
      ...baldFilterPromptCopy[locale],
    })),
  ]),
) as Record<MarketingLocale, MarketingPrompt[]>;

const localizedBuzzCutFilterPrompts = Object.fromEntries(
  MARKETING_LOCALES.map((locale) => [
    locale,
    internalToolPrompts["buzz-cut-filter"].map((prompt) => ({
      ...prompt,
      ...buzzCutFilterPromptCopy[locale],
    })),
  ]),
) as Record<MarketingLocale, MarketingPrompt[]>;

const localizedHairColorPrompts = Object.fromEntries(
  MARKETING_LOCALES.map((locale) => [
    locale,
    internalToolPrompts["ai-hair-color-changer"].map((prompt) => ({
      ...prompt,
      ...hairColorPromptCopy[locale],
    })),
  ]),
) as Record<MarketingLocale, MarketingPrompt[]>;

const localizedProductPhotographyPrompts = Object.fromEntries(
  MARKETING_LOCALES.map((locale) => [
    locale,
    internalToolPrompts["ai-product-photography"].map((prompt) => ({
      ...prompt,
      ...productPhotographyPromptCopy[locale],
    })),
  ]),
) as Record<MarketingLocale, MarketingPrompt[]>;

const localizedPhotoRestorationPrompts = Object.fromEntries(
  MARKETING_LOCALES.map((locale) => [
    locale,
    internalToolPrompts["photo-restoration"].map((prompt) => ({
      ...prompt,
      ...photoRestorationPromptCopy[locale],
    })),
  ]),
) as Record<MarketingLocale, MarketingPrompt[]>;

export function getInternalToolPrompts(toolSlug: string, locale: MarketingLocale = "en") {
  if (toolSlug === retroPosterSlug) return [getRetroPosterPreset(locale)];
  if (toolSlug === bigHeadPhotoSlug) return [getBigHeadPhotoPreset(locale)];
  if (toolSlug === futureArtSlug) return [getFutureArtPreset(locale)];
  if (toolSlug === "ai-age-filter") return localizedAgeFilterPrompts[locale];
  if (toolSlug === "bald-filter") return localizedBaldFilterPrompts[locale];
  if (toolSlug === "buzz-cut-filter") return localizedBuzzCutFilterPrompts[locale];
  if (toolSlug === "ai-hair-color-changer") return localizedHairColorPrompts[locale];
  if (toolSlug === "ai-product-photography") return localizedProductPhotographyPrompts[locale];
  if (toolSlug === "photo-restoration") return localizedPhotoRestorationPrompts[locale];
  return internalToolPrompts[toolSlug] ?? [];
}

export function isFixedStyleMarketingTool(toolSlug: string) {
  return fixedStyleToolSlugs.has(toolSlug);
}
