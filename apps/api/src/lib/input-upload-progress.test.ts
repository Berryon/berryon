import { expect, it } from "vitest";
import {
  finishInputUpload,
  inputUpload,
  inputUploadPercent,
  setInputUploadPercent,
} from "./input-upload-progress";

it("reports whole percents only while the task is active", () => {
  const task = { id: "task", projectId: null };
  expect(inputUploadPercent({ id: "task", status: "running" })).toBeNull();
  setInputUploadPercent(task, 41.9);
  expect(inputUploadPercent({ id: "task", status: "running" })).toBe(41);
  expect(inputUploadPercent({ id: "task", status: "queued" })).toBe(41);
  expect(inputUploadPercent({ id: "task", status: "cancelled" })).toBeNull();
  setInputUploadPercent(task, 130);
  expect(inputUploadPercent({ id: "task", status: "running" })).toBe(99);
  inputUpload("task").failures = 2;
  finishInputUpload(task);
  expect(inputUploadPercent({ id: "task", status: "running" })).toBeNull();
  expect(inputUpload("task").failures).toBe(0);
  finishInputUpload(task);
});
