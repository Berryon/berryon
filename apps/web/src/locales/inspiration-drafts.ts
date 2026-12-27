export const inspirationDrafts = {
  zh: {
    roles: { light: "光影", composition: "构图", palette: "配色", material: "材质" },
    item: (n: number) => `图 ${n}`,
    plan: (brief: string) => `保留我的主体，参考以下要点整理设计方案，先别生图。${brief}`,
    similar: (n: number, traits: string) =>
      `请仅用公开关键词再搜一组接近图 ${n} 的设计参考，保留主体、构图和表现手法。不要上传图片或生图。参考特征「${traits}」`,
  },
  en: {
    roles: { light: "Light", composition: "Layout", palette: "Color", material: "Material" },
    item: (n: number) => `Card ${n}`,
    plan: (brief: string) =>
      `Keep my subject and draft a design plan using these traits. Do not generate yet. ${brief}`,
    similar: (n: number, traits: string) =>
      `Use public keywords only to search for more references matching card ${n}'s subject, layout and medium. Do not upload or generate images. Visual traits “${traits}”`,
  },
  ja: {
    roles: { light: "光", composition: "構図", palette: "配色", material: "質感" },
    item: (n: number) => `画像 ${n}`,
    plan: (brief: string) =>
      `被写体はそのままで、次の特徴を参考にデザイン案をまとめてください。まだ画像は生成しないでください。 ${brief}`,
    similar: (n: number, traits: string) =>
      `公開キーワードだけで、画像 ${n} と被写体・構図・表現技法が似た参考例を探してください。画像のアップロードや生成はしないでください。 “${traits}”`,
  },
  ko: {
    roles: { light: "조명", composition: "구도", palette: "색상", material: "질감" },
    item: (n: number) => `이미지 ${n}`,
    plan: (brief: string) =>
      `주제를 유지하고 다음 특징을 활용해 디자인을 제안해 주세요. 아직 이미지는 생성하지 마세요. ${brief}`,
    similar: (n: number, traits: string) =>
      `공개 키워드만 사용해 이미지 ${n} 와 주제, 구도, 표현 기법이 비슷한 참고 자료를 찾아 주세요. 이미지를 업로드하거나 생성하지 마세요. “${traits}”`,
  },
  es: {
    roles: { light: "Luz", composition: "Composición", palette: "Color", material: "Material" },
    item: (n: number) => `Imagen ${n}`,
    plan: (brief: string) =>
      `Conserva mi sujeto y propón un diseño con estos rasgos. No generes imágenes todavía. ${brief}`,
    similar: (n: number, traits: string) =>
      `Usa solo palabras clave públicas para buscar referencias con el sujeto, la composición y la técnica de la imagen ${n}. No subas ni generes imágenes. “${traits}”`,
  },
  fr: {
    roles: {
      light: "Lumière",
      composition: "Composition",
      palette: "Couleurs",
      material: "Matière",
    },
    item: (n: number) => `Image ${n}`,
    plan: (brief: string) =>
      `Garde mon sujet et propose une direction visuelle à partir de ces éléments. Ne génère pas encore d’image. ${brief}`,
    similar: (n: number, traits: string) =>
      `Avec des mots-clés publics uniquement, cherche des références reprenant le sujet, la composition et la technique de l’image ${n}. Ne téléverse ni ne génère d’image. “${traits}”`,
  },
  de: {
    roles: { light: "Licht", composition: "Komposition", palette: "Farben", material: "Material" },
    item: (n: number) => `Bild ${n}`,
    plan: (brief: string) =>
      `Behalte mein Motiv bei und entwirf ein Konzept mit diesen Merkmalen. Erstelle noch kein Bild. ${brief}`,
    similar: (n: number, traits: string) =>
      `Suche nur mit öffentlichen Stichwörtern nach Vorlagen mit Motiv, Aufbau und Technik von Bild ${n}. Lade keine Bilder hoch und erzeuge keine. “${traits}”`,
  },
  pt: {
    roles: { light: "Luz", composition: "Composição", palette: "Cores", material: "Material" },
    item: (n: number) => `Imagem ${n}`,
    plan: (brief: string) =>
      `Mantenha o tema e proponha um design com estas características. Ainda não gere imagens. ${brief}`,
    similar: (n: number, traits: string) =>
      `Use apenas palavras-chave públicas para buscar referências com o tema, a composição e a técnica da imagem ${n}. Não envie nem gere imagens. “${traits}”`,
  },
  it: {
    roles: { light: "Luce", composition: "Composizione", palette: "Colori", material: "Materiale" },
    item: (n: number) => `Immagine ${n}`,
    plan: (brief: string) =>
      `Mantieni il soggetto e proponi un progetto con queste caratteristiche. Non generare ancora immagini. ${brief}`,
    similar: (n: number, traits: string) =>
      `Cerca riferimenti con soggetto, composizione e tecnica simili all’immagine ${n} usando solo parole chiave pubbliche. Non caricare né generare immagini. “${traits}”`,
  },
  nl: {
    roles: { light: "Licht", composition: "Compositie", palette: "Kleur", material: "Materiaal" },
    item: (n: number) => `Afbeelding ${n}`,
    plan: (brief: string) =>
      `Behoud mijn onderwerp en stel een ontwerp voor met deze kenmerken. Genereer nog geen beeld. ${brief}`,
    similar: (n: number, traits: string) =>
      `Zoek alleen met openbare trefwoorden naar voorbeelden met het onderwerp, de compositie en de techniek van afbeelding ${n}. Upload of genereer geen beelden. “${traits}”`,
  },
  ru: {
    roles: { light: "Свет", composition: "Композиция", palette: "Цвет", material: "Материал" },
    item: (n: number) => `Пример ${n}`,
    plan: (brief: string) =>
      `Сохрани мой объект и предложи дизайн с учётом этих особенностей. Пока не создавай изображение. ${brief}`,
    similar: (n: number, traits: string) =>
      `Используй только общедоступные ключевые слова. Найди примеры с тем же объектом, композицией и техникой, что в примере ${n}. Не загружай и не создавай изображения. “${traits}”`,
  },
  ar: {
    roles: { light: "الإضاءة", composition: "التكوين", palette: "الألوان", material: "الخامة" },
    item: (n: number) => `الصورة ${n}`,
    plan: (brief: string) =>
      `احتفظ بالموضوع واقترح تصميماً يجمع هذه السمات. لا تولّد صوراً الآن. ${brief}`,
    similar: (n: number, traits: string) =>
      `ابحث باستخدام كلمات مفتاحية عامة فقط عن مراجع تشبه الصورة ${n} في الموضوع والتكوين والأسلوب. لا ترفع صوراً ولا تولّدها. “${traits}”`,
  },
  th: {
    roles: { light: "แสง", composition: "องค์ประกอบ", palette: "สี", material: "วัสดุ" },
    item: (n: number) => `ภาพ ${n}`,
    plan: (brief: string) => `คงตัวแบบเดิมและเสนอแนวทางออกแบบตามลักษณะเหล่านี้ ยังไม่ต้องสร้างภาพ ${brief}`,
    similar: (n: number, traits: string) =>
      `ใช้เฉพาะคำค้นสาธารณะเพื่อหาภาพอ้างอิงที่มีตัวแบบ องค์ประกอบ และเทคนิคเหมือนภาพที่ ${n} อย่าอัปโหลดหรือสร้างภาพ “${traits}”`,
  },
  he: {
    roles: { light: "תאורה", composition: "קומפוזיציה", palette: "צבעים", material: "חומר" },
    item: (n: number) => `תמונה ${n}`,
    plan: (brief: string) =>
      `שמור על הנושא שלי והצע עיצוב לפי המאפיינים האלה. עדיין אין ליצור תמונות. ${brief}`,
    similar: (n: number, traits: string) =>
      `חפש בעזרת מילות מפתח ציבוריות בלבד דוגמאות עם נושא, קומפוזיציה וטכניקה דומים לתמונה ${n}. אין להעלות או ליצור תמונות. “${traits}”`,
  },
};
