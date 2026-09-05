import type { Config } from "@react-router/dev/config";
import { publicPrerenderPaths } from "./public-routes";

export default {
  appDirectory: "src",
  prerender: publicPrerenderPaths,
  ssr: false,
} satisfies Config;
