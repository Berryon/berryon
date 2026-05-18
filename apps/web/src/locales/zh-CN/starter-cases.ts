export const starterCases = {
  eyebrow: "画布样板",
  title: "打开一个真实项目画布",
  description: "从已经排好的无限画布开始：看清楚该上传什么、生成什么、结果应该怎么摆放。",
  featured: "精选",
  openCase: "打开 {{title}} 样板",
  tags: {
    beauty: "美妆",
    campaign: "Campaign",
    reference: "参考",
    food: "餐饮",
    social: "社媒",
    character: "角色",
    packaging: "包装",
    interior: "空间",
    product: "产品",
    event: "活动",
    poster: "海报",
    tech: "科技",
  },
  items: {
    aurelLeaf: {
      title: "植物护肤 Campaign",
      description: "把产品 brief 展开成主视觉、社媒裁切、产品细节和视频首帧的清雅样板。",
      projectName: "Aurel Leaf Serum Campaign Board",
      blocks: {
        brief: {
          title: "01 / 项目 Brief",
          body: "为一个虚构植物精华品牌探索首发视觉。\n\n受众：高端护肤消费者。\n气质：清透植物活力、安静高级、晨光、玻璃与叶影。\n产出：主视觉、竖版海报、社媒封面、产品细节图、视频首帧。",
        },
        references: {
          title: "02 / 参考方向",
          body: "把 6-10 张参考放在这里。\n\n可放：产品瓶、叶片透光、玻璃质感、浅绿配色、清新阴影、干净的 editorial beauty 摄影。\n\n参考要精准，避免泛泛的 SPA 风。",
        },
        upload: {
          title: "把产品图放这里",
          body: "上传产品瓶、包装草图或参考图。生成图生图方向前，先选中它。",
        },
        directionA: {
          title: "生成方向 A",
          body: "Clinical botanical 主视觉。\n\n重点：玻璃瓶、浅色叶片、白色石材、晨光、清透新鲜感。",
        },
        directionB: {
          title: "生成方向 B",
          body: "Editorial beauty campaign。\n\n重点：优雅产品摆放、柔和肤色光、植物阴影、杂志式裁切。",
        },
        directionC: {
          title: "生成方向 C",
          body: "透明材质研究。\n\n重点：精华质地、玻璃折射、露珠、微距细节、高级产品真实感。",
        },
        directionD: {
          title: "生成方向 D",
          body: "社媒封面系统。\n\n重点：竖版构图、清晰留白、产品 + 植物点缀、可放标题的位置。",
        },
        refinement: {
          title: "04 / 迭代记录",
          body: "第一批生成后：\n\n- 保留最清新的构图。\n- 如果太商业，降低绿色饱和度。\n- 用局部重绘调整标签、背景和叶片位置。\n- 从胜出方向继续生成 2-3 个裁切。\n- 被淘汰的方向先往下挪，不要急着删。",
        },
        heroResult: {
          title: "05 / 最终主视觉",
          body: "把最强的一张主视觉放这里。\n\n目标：一张能放进 campaign deck 或落地页首屏的图。\n\n按最终用途选择 4:5 或 16:9。",
        },
        assetSet: {
          title: "06 / 输出资产",
          body: "把最终资产排在这里：\n\n- 竖版海报\n- 社媒方图\n- 产品细节\n- Banner 裁切\n- 视频首帧",
        },
        nextActions: {
          title: "07 / 在这张画布上怎么做",
          body: "1. 在左侧上传或粘贴产品参考。\n2. 选中参考图，依次运行中间的生成任务。\n3. 把最好的结果拖到右侧。\n4. 围绕一张主视觉继续变体和局部重绘。\n5. 选中最终资产导出。",
        },
      },
    },
    coffeeLaunch: {
      title: "精品咖啡季节上新",
      description: "面向咖啡店新品、菜单卡、社媒发布和包装贴纸的温暖结构化画布。",
      projectName: "Boutique Coffee Seasonal Launch Board",
      blocks: {
        brief: {
          title: "01 / 项目 Brief",
          body: "为一个虚构精品咖啡店做季节上新 campaign。\n\n气质：吧台晨光、柑橘甜点、咖啡豆、克制的本地手作感。\n产出：主海报、菜单卡、社媒方图、包装贴纸、视频首帧。",
        },
        references: {
          title: "02 / 参考方向",
          body: "收集陶瓷杯、吧台光线、咖啡豆、甜点、菜单字体、手持细节和温暖 editorial 咖啡场景。\n\n要有品味，不要泛泛的 cozy。",
        },
        upload: {
          title: "把菜单或产品图放这里",
          body: "上传杯子、包装、甜点或店内参考，让 campaign 有真实依据。",
        },
        directionA: {
          title: "生成方向 A",
          body: "Morning ritual。\n\n重点：安静吧台、陶瓷杯、蒸汽、自然光、清爽季节感。",
        },
        directionB: {
          title: "生成方向 B",
          body: "Citrus roast。\n\n重点：橙皮、酥皮碎屑、咖啡质感、温暖产品静物。",
        },
        directionC: {
          title: "生成方向 C",
          body: "Menu editorial。\n\n重点：精致菜单卡、小物件、平衡的字体留白。",
        },
        directionD: {
          title: "生成方向 D",
          body: "Social launch poster。\n\n重点：方图裁切、明确焦点、微妙的季节活力。",
        },
        refinement: {
          title: "04 / 迭代记录",
          body: "生成后：\n\n- 保留温暖，但避免整张图过橙。\n- 检查食物是否真实、有食欲。\n- 产出一张横版和一张方图。\n- 最终图里尽量复用同一个杯子或包装语言。",
        },
        heroResult: {
          title: "05 / 最终主海报",
          body: "把最强的季节上新图放这里。\n\n它应该能作为主海报，同时容易裁成社媒图。",
        },
        assetSet: {
          title: "06 / 输出资产",
          body: "把最终资产排在这里：\n\n- 主海报\n- 菜单细节\n- 社媒方图\n- 贴纸或杯身标签\n- 视频首帧",
        },
        nextActions: {
          title: "07 / 在这张画布上怎么做",
          body: "1. 加入产品和咖啡店参考。\n2. 生成四个 campaign 方向。\n3. 比较温暖感、食欲和清晰度。\n4. 把最佳方向扩展成发布资产组。\n5. 导出海报和社媒裁切。",
        },
      },
    },
    designerToy: {
      title: "潮玩角色发布",
      description: "围绕角色一致性、包装概念、表情表和发布海报展开的角色画布。",
      projectName: "Designer Toy Character Launch Board",
      blocks: {
        brief: {
          title: "01 / 项目 Brief",
          body: "为一个原创收藏玩具角色做发布画布。\n\n气质：有趣但高级、gallery edition、乙烯基质感、清晰剪影。\n产出：主视觉、包装 mockup、表情表、社媒海报、视频首帧。",
        },
        references: {
          title: "02 / 角色参考",
          body: "收集剪影、材质、表情、包装和陈列参考。\n\n优先保持一致：同一张脸、同一比例、同一表面质感。",
        },
        upload: {
          title: "把草图或角色参考放这里",
          body: "上传草图、玩具照片或 mood reference，作为所有生成的锚点。",
        },
        directionA: {
          title: "生成方向 A",
          body: "Soft guardian。\n\n重点：圆润剪影、温和表情、高级 vinyl、柔和影棚光。",
        },
        directionB: {
          title: "生成方向 B",
          body: "Street collectible。\n\n重点：更强姿势、贴纸细节、货架发布感、干净背景。",
        },
        directionC: {
          title: "生成方向 C",
          body: "Gallery edition。\n\n重点：极简底座、雕塑形体、克制颜色、收藏价值感。",
        },
        directionD: {
          title: "生成方向 D",
          body: "Mini mascot set。\n\n重点：表情变体、小姿势、发布 teaser 素材。",
        },
        refinement: {
          title: "04 / 迭代记录",
          body: "生成后：\n\n- 先锁定最佳剪影。\n- 保持脸和比例一致。\n- 角色稳定后再做包装。\n- 变体只改变表情，不要变成新角色。",
        },
        heroResult: {
          title: "05 / 最终发布主视觉",
          body: "把最强的角色主视觉放这里。\n\n它应该一眼传达这个玩具的性格。",
        },
        assetSet: {
          title: "06 / 输出资产",
          body: "把最终资产排在这里：\n\n- 发布主视觉\n- 包装盒 mockup\n- 表情表\n- 社媒海报\n- 视频首帧",
        },
        nextActions: {
          title: "07 / 在这张画布上怎么做",
          body: "1. 加入角色草图和材质参考。\n2. 生成剪影方向。\n3. 选择一个角色语言。\n4. 继续做包装和表情变体。\n5. 导出发布素材组。",
        },
      },
    },
    interiorPlacement: {
      title: "家居产品空间置入",
      description: "把家具或家居产品放入高级室内场景，用于 campaign 和社媒资产。",
      projectName: "Interior Product Placement Board",
      blocks: {
        brief: {
          title: "01 / 项目 Brief",
          body: "为一个虚构家居产品创建 campaign 场景。\n\n气质：现代生活、自然光、安静建筑感、植物、优质材质。\n产出：空间主视觉、竖版广告、产品细节、轮播封面、banner。",
        },
        references: {
          title: "02 / 材质参考",
          body: "收集空间参考、产品照片、材质样本、植物影子和建筑光线。\n\n产品必须清楚、尺度可信。",
        },
        upload: {
          title: "把产品图放这里",
          body: "上传椅子、灯、桌子或装饰物。生成空间前先选中它。",
        },
        directionA: {
          title: "生成方向 A",
          body: "Morning minimal。\n\n重点：明亮房间、简单构图、产品可见度强。",
        },
        directionB: {
          title: "生成方向 B",
          body: "Botanical lounge。\n\n重点：植物、柔和阴影、放松但高级的生活方式。",
        },
        directionC: {
          title: "生成方向 C",
          body: "Warm stone。\n\n重点：石材、亚麻、陶瓷、中性色、editorial 家居造型。",
        },
        directionD: {
          title: "生成方向 D",
          body: "Gallery apartment。\n\n重点：艺术墙、雕塑感家具、安静奢华的室内感。",
        },
        refinement: {
          title: "04 / 迭代记录",
          body: "生成后：\n\n- 淘汰产品尺度不对的房间。\n- 调整阴影和落地接触。\n- 保留一个主角度和一个细节裁切。\n- 避免空间太抢，导致产品被藏起来。",
        },
        heroResult: {
          title: "05 / 最终空间主视觉",
          body: "把最强的室内场景放这里。\n\n它应该同时展示产品、氛围和使用场景。",
        },
        assetSet: {
          title: "06 / 输出资产",
          body: "把最终资产排在这里：\n\n- 空间主视觉\n- 竖版广告\n- 产品细节\n- 轮播封面\n- Banner 裁切",
        },
        nextActions: {
          title: "07 / 在这张画布上怎么做",
          body: "1. 加入产品和空间参考。\n2. 生成置入方向。\n3. 比较尺度、光线和产品可见度。\n4. 细化胜出的空间图。\n5. 导出 campaign 裁切。",
        },
      },
    },
    exhibitionKv: {
      title: "展览活动 KV 系统",
      description: "为活动主视觉、海报、票券、社媒封面和装置感图形搭建 campaign 画布。",
      projectName: "Exhibition Key Visual Campaign Board",
      blocks: {
        brief: {
          title: "01 / 项目 Brief",
          body: "为一个虚构独立展览创建视觉系统。\n\n气质：画廊夜晚、光装置、植物雕塑、安静能量。\n产出：主 KV、竖版海报、票券、社媒封面、banner 裁切。",
        },
        references: {
          title: "02 / 视觉参考",
          body: "收集装置光、画廊墙面、雕塑形体、海报字体、票券系统和社媒裁切参考。\n\n保持整个系统一致。",
        },
        upload: {
          title: "把主题或作品参考放这里",
          body: "上传作品、场地氛围、装置参考或字体灵感。",
        },
        directionA: {
          title: "生成方向 A",
          body: "Light garden。\n\n重点：发光装置、有机形态、优雅活动能量。",
        },
        directionB: {
          title: "生成方向 B",
          body: "Quiet sculpture。\n\n重点：物体、阴影、画廊墙面、克制 editorial 氛围。",
        },
        directionC: {
          title: "生成方向 C",
          body: "Night opening。\n\n重点：更暗的气氛、暗示观众、精致 glow。",
        },
        directionD: {
          title: "生成方向 D",
          body: "Editorial grid。\n\n重点：结构化海报系统、强裁切、给活动文字留位置。",
        },
        refinement: {
          title: "04 / 迭代记录",
          body: "生成后：\n\n- 选择一个视觉隐喻。\n- 保持海报层级可读。\n- 同时产出竖版和横版。\n- 避免像普通音乐活动海报。",
        },
        heroResult: {
          title: "05 / 最终主 KV",
          body: "把主 KV 放这里。\n\n它应该能支撑整个 campaign 系统，而不只是一张图。",
        },
        assetSet: {
          title: "06 / 输出资产",
          body: "把最终资产排在这里：\n\n- 主 KV\n- 竖版海报\n- 票券/pass\n- 社媒封面\n- Banner 裁切",
        },
        nextActions: {
          title: "07 / 在这张画布上怎么做",
          body: "1. 加入主题和视觉参考。\n2. 生成四个 KV 方向。\n3. 选择一个系统语言。\n4. 细化海报可读性和裁切。\n5. 导出活动资产组。",
        },
      },
    },
    smartSpeaker: {
      title: "智能音箱产品 Campaign",
      description: "面向科技产品的材质研究、生活场景、产品广告、细节图和发布 banner 画布。",
      projectName: "Smart Speaker Product Campaign Board",
      blocks: {
        brief: {
          title: "01 / 项目 Brief",
          body: "为一个虚构极简智能音箱做发布 campaign。\n\n气质：安静智能、哑光材质、声波光、现代家庭和桌面场景。\n产出：产品主广告、竖版海报、产品微距、社媒方图、banner。",
        },
        references: {
          title: "02 / 产品参考",
          body: "收集产品形态、材质、桌面场景、客厅、声波光线和微距纹理参考。\n\n谨慎使用强调色，让产品保持高级。",
        },
        upload: {
          title: "把产品草图放这里",
          body: "上传产品渲染、草图或形态参考。生成方向时保持它被选中。",
        },
        directionA: {
          title: "生成方向 A",
          body: "Quiet intelligence。\n\n重点：极简产品主视觉、哑光表面、精准光线。",
        },
        directionB: {
          title: "生成方向 B",
          body: "Home rhythm。\n\n重点：生活场景、柔和声波光、温暖日常使用感。",
        },
        directionC: {
          title: "生成方向 C",
          body: "Signal glow。\n\n重点：抽象声波、克制蓝绿色光、产品剪影。",
        },
        directionD: {
          title: "生成方向 D",
          body: "Desk companion。\n\n重点：现代桌面、近距离产品尺度、实用而平静。",
        },
        refinement: {
          title: "04 / 迭代记录",
          body: "生成后：\n\n- 保持产品形状一致。\n- 避免泛泛的霓虹科技感。\n- 细化一张微距图和一张生活场景。\n- 检查产品是否仍然是视觉焦点。",
        },
        heroResult: {
          title: "05 / 最终产品广告",
          body: "把最强的产品 campaign 图放这里。\n\n它应该有发布级质感，并且足够高级。",
        },
        assetSet: {
          title: "06 / 输出资产",
          body: "把最终资产排在这里：\n\n- 产品主广告\n- 竖版海报\n- 微距细节\n- 社媒方图\n- Banner 裁切",
        },
        nextActions: {
          title: "07 / 在这张画布上怎么做",
          body: "1. 加入产品和材质参考。\n2. 生成 campaign 方向。\n3. 比较高级感和产品清晰度。\n4. 细化主视觉和微距裁切。\n5. 导出发布资产。",
        },
      },
    },
  },
};
