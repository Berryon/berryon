import { registerHooks } from "node:module";
import { resolve } from "./css-stub-loader.mjs";

registerHooks({ resolve });
