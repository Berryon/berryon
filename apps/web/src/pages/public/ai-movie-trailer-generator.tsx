import type { MetaFunction } from "react-router";
import { getPublicLocale } from "@/lib/public-locale";
import { createPublicPageMeta } from "@/lib/public-page-meta";
import { VideoIntentLander } from "../../../marketing/components/marketing/VideoIntentLander";
import { getVideoIntentCopy } from "../../../marketing/data/locales/video-intent-pages";
import {
  aiMovieTrailerGenerator,
  videoIntentOgPath,
  videoIntentPageLocales,
} from "../../../marketing/data/video-intent-pages";

export const handle = { indexable: true };

export const meta: MetaFunction = (args) => {
  const copy = getVideoIntentCopy("trailer", getPublicLocale(args.location.pathname));
  return createPublicPageMeta({
    availableLocales: videoIntentPageLocales,
    canonicalPath: aiMovieTrailerGenerator.route,
    description: copy.description,
    imagePath: videoIntentOgPath(aiMovieTrailerGenerator),
    title: copy.title,
  })(args);
};

export default function AiMovieTrailerGeneratorPage() {
  return <VideoIntentLander pageId="trailer" />;
}
