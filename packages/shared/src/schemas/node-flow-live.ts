import { z } from "zod";

export const NODE_FLOW_FILM_COMMENT_KINDS = ["chat", "float", "join", "gift"] as const;
export const MAX_NODE_FLOW_FILM_COMMENTS = 40;

export const nodeFlowFilmCommentSchema = z.strictObject({
  kind: z.enum(NODE_FLOW_FILM_COMMENT_KINDS),
  at: z.number().finite().min(0).max(3_600),
  name: z.string().max(24).optional(),
  text: z.string().max(60),
  icon: z.string().max(8).optional(),
  count: z.number().int().min(1).max(99_999).optional(),
});
export type NodeFlowFilmComment = z.infer<typeof nodeFlowFilmCommentSchema>;

export const nodeFlowFilmTranslationsSchema = z.array(z.string().max(160)).max(12);

export const nodeFlowFilmLiveSchema = z.strictObject({
  enabled: z.boolean(),
  host: z.string().max(24),
  note: z.string().max(24).optional(),
  viewers: z.string().max(14).optional(),
});
export type NodeFlowFilmLive = z.infer<typeof nodeFlowFilmLiveSchema>;
