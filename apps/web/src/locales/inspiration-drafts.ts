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
};
