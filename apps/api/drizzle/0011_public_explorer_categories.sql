CREATE TABLE "explore_categories" (
	"slug" text PRIMARY KEY NOT NULL,
	"label_zh" text NOT NULL,
	"label_en" text NOT NULL,
	"description_zh" text,
	"description_en" text,
	"sort_order" integer NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "explore_works" ADD COLUMN "public_category_slug" text;--> statement-breakpoint
CREATE INDEX "explore_categories_active_sort_idx" ON "explore_categories" USING btree ("is_active","sort_order");--> statement-breakpoint
ALTER TABLE "explore_works" ADD CONSTRAINT "explore_works_public_category_slug_explore_categories_slug_fk" FOREIGN KEY ("public_category_slug") REFERENCES "public"."explore_categories"("slug") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "explore_works_public_category_updated_idx" ON "explore_works" USING btree ("public_category_slug","updated_at");--> statement-breakpoint
INSERT INTO "explore_categories" (
  "slug",
  "label_zh",
  "label_en",
  "description_zh",
  "description_en",
  "sort_order",
  "is_active"
) VALUES
  (
    'brand-visuals',
    '品牌与视觉系统',
    'Brand & Visual Systems',
    'Logo、品牌主视觉、账号视觉、品牌调性延展。',
    'Logos, key visuals, account identity, and brand system extensions.',
    10,
    true
  ),
  (
    'ecommerce-product',
    '电商商品图',
    'E-commerce Product Images',
    '主图、详情图、卖点图、套装图。',
    'Main images, detail images, benefit images, and bundle images.',
    20,
    true
  ),
  (
    'paid-ad-creative',
    '付费广告素材',
    'Paid Ad Creatives',
    '短视频首帧、信息流广告、投放变体。',
    'Short-video first frames, feed ads, and campaign variants.',
    30,
    true
  ),
  (
    'small-business',
    '小店经营素材',
    'Small Business Assets',
    '菜单、活动海报、价目表、门店公告。',
    'Menus, event posters, price lists, and store announcements.',
    40,
    true
  ),
  (
    'creator-content',
    '内容创作者素材',
    'Creator Content Assets',
    '视频封面、栏目封面、账号视觉。',
    'Video covers, series covers, and creator account visuals.',
    50,
    true
  ),
  (
    'local-services',
    '本地服务业素材',
    'Local Service Marketing',
    '美容、健身、餐饮、教育、摄影等服务业营销素材。',
    'Marketing assets for beauty, fitness, food, education, photography, and local services.',
    60,
    true
  ),
  (
    'knowledge-products',
    '知识/IP 产品素材',
    'Knowledge & IP Products',
    '课程封面、电子书封面、直播预告。',
    'Course covers, ebook covers, and livestream announcements.',
    70,
    true
  ),
  (
    'marketplace-listings',
    'Marketplace 素材',
    'Marketplace Listing Assets',
    'Listing 图、详情页、SKU 对比、review-led ad frame。',
    'Listing images, detail pages, SKU comparisons, and review-led ad frames.',
    80,
    true
  )
ON CONFLICT ("slug") DO UPDATE SET
  "label_zh" = EXCLUDED."label_zh",
  "label_en" = EXCLUDED."label_en",
  "description_zh" = EXCLUDED."description_zh",
  "description_en" = EXCLUDED."description_en",
  "sort_order" = EXCLUDED."sort_order",
  "is_active" = EXCLUDED."is_active",
  "updated_at" = now();
