import type { MaterializedArtifact, WorkflowTaskRecord } from "../../workflow/contracts";

export type SettlementTaskRow = Omit<WorkflowTaskRecord, "createdAt" | "deletedAt"> & {
  projectId: string | null;
  userId: string;
  type: "image_generate" | "video_generate" | "video_edit";
  source: string;
  creditsReserved: number;
  creditsFromDaily: number;
  creditsFromSubscription: number;
  creditsFromPermanent: number;
  creditsReservationStatus: "pending" | "reserved" | "consumed" | "refunded" | "failed";
  createdAt: Date;
  errorCode: string | null;
  deletedAt: Date | null;
};

export type SettlementAttemptRow = {
  attemptId: string;
  taskId: string;
  status: string;
  providerRequestId: string | null;
  startedAt: Date | null;
};

export type ImageLabels = {
  operation: "generate" | "upscale" | "bg_remove" | "inpaint" | "decompose" | "expand";
  prompt: string;
  negativePrompt: string | null;
  model: string;
  aspectRatio: string | null;
  imageSize: string | null;
};

export type VideoLabels = {
  prompt: string;
  model: string;
  aspectRatio: string | null;
  resolution: string | null;
  duration: number | null;
  sourceVideoUrl: string | null;
};

export type PersistedMedia = {
  id: string;
  r2Key: string;
  r2Url: string;
  coverR2Url: string | null;
  mediaType: "image" | "video";
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
};

export type PersistedImage = PersistedMedia & { mediaType: "image" };
export type PersistedVideo = PersistedMedia & { mediaType: "video" };

export type ImageArtifact = MaterializedArtifact & {
  mediaType: "image";
  width: number;
  height: number;
};

export type VideoArtifact = Omit<MaterializedArtifact, "mediaType" | "duration"> & {
  mediaType: "video";
  width: number;
  height: number;
  duration: number | null;
};
