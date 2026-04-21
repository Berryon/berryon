/**
 * AI Videos Routes
 * Currently only user-upload flow. AI video generation lives under /ai-images/video
 * and is not re-routed here (separate concern; renaming is out of scope).
 */

import { Hono } from "hono";
import presignRoute from "./presign";

const aiVideosRoute = new Hono().route("/presign", presignRoute);

export default aiVideosRoute;
