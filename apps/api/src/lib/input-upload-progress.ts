import { publishRealtimeEvent } from "./realtime-bus";

const PUBLISH_INTERVAL_MS = 2000;
const MAX_UNCONFIRMED_PERCENT = 99;

interface InputUpload {
  percent: number;
  failures: number;
  urls: Map<string, string>;
  publishedAt: number;
}
const uploads = new Map<string, InputUpload>();

export function inputUpload(taskId: string): InputUpload {
  let upload = uploads.get(taskId);
  if (!upload) {
    upload = { percent: 0, failures: 0, urls: new Map(), publishedAt: 0 };
    uploads.set(taskId, upload);
  }
  return upload;
}

export function setInputUploadPercent(
  task: { id: string; projectId: string | null },
  percent: number,
) {
  const upload = inputUpload(task.id);
  upload.percent = Math.max(0, Math.min(MAX_UNCONFIRMED_PERCENT, Math.floor(percent)));
  if (Date.now() - upload.publishedAt < PUBLISH_INTERVAL_MS) return;
  upload.publishedAt = Date.now();
  publish(task);
}

export function finishInputUpload(task: { id: string; projectId: string | null }) {
  if (uploads.delete(task.id)) publish(task);
}

export function inputUploadPercent(task: { id: string; status: string }): number | null {
  if (task.status !== "queued" && task.status !== "running") return null;
  return uploads.get(task.id)?.percent ?? null;
}

function publish({ id, projectId }: { id: string; projectId: string | null }) {
  if (!projectId) return;
  publishRealtimeEvent(
    { kind: "generation_task", projectId, taskId: id, status: "running" },
    { crossProcess: false },
  );
}
