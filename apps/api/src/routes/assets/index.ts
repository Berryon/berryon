import { Hono } from "hono";
import { canvasRoute } from "./canvas";
import { copyRoute } from "./copy";
import { crudRoute } from "./crud";
import { folderContentsRoute } from "./folder-contents";
import { folderCopyRoute } from "./folder-copy";
import { folderDeleteTreeRoute } from "./folder-delete-tree";
import { folderInitializeRoute } from "./folder-initialize";
import { foldersRoute } from "./folders";
import { presignRoute } from "./presign";
import { usageRoute } from "./usage";

export const assetsRoute = new Hono()
  .route("/presign", presignRoute)
  .route("/folders", foldersRoute)
  .route("/folders", folderInitializeRoute)
  .route("/folders", folderContentsRoute)
  .route("/folders", folderCopyRoute)
  .route("/folders", folderDeleteTreeRoute)
  .route("/usage", usageRoute)
  .route("/", canvasRoute)
  .route("/", copyRoute)
  .route("/", crudRoute);
