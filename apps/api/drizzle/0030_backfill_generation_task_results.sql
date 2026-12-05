UPDATE "generation_tasks" AS task
SET "results" = (
  SELECT jsonb_agg(
    jsonb_build_object(
      'mediaId', asset.id::text,
      'url', asset.r2_url,
      'mediaType', 'image'
    )
    ORDER BY legacy.ordinality
  )
  FROM unnest(task.result_image_ids) WITH ORDINALITY AS legacy(media_id, ordinality)
  JOIN "ai_images" AS asset ON asset.id::text = legacy.media_id
)
WHERE task.status = 'succeeded'
  AND task.results IS NULL
  AND task.result_image_ids IS NOT NULL;--> statement-breakpoint

UPDATE "generation_tasks" AS task
SET "results" = jsonb_build_array(
  jsonb_build_object(
    'mediaId', asset.id::text,
    'url', asset.r2_url,
    'mediaType', 'image'
  )
)
FROM "ai_images" AS asset
WHERE task.status = 'succeeded'
  AND task.results IS NULL
  AND task.result_image_id = asset.id
  AND task.result_image_ids IS NULL;--> statement-breakpoint

UPDATE "generation_tasks" AS task
SET "results" = jsonb_build_array(
  jsonb_build_object(
    'mediaId', asset.id::text,
    'url', asset.r2_url,
    'mediaType', 'video'
  )
)
FROM "ai_images" AS asset
WHERE task.status = 'succeeded'
  AND task.results IS NULL
  AND task.result_video_id = asset.id;
