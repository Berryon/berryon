import assert from "node:assert/strict";
import test from "node:test";
import {
  readGenerationBinding,
  sanitizeSerializableMeta,
  writeGenerationBinding,
} from "./generation-binding";

test("readGenerationBinding prefers the new nested generation structure", () => {
  const binding = readGenerationBinding({
    source: "generating",
    generation: {
      version: 1,
      taskId: "task-new",
      outputIndex: 2,
      status: "pending",
      mediaType: "image",
    },
  });

  assert.deepEqual(binding, {
    version: 1,
    taskId: "task-new",
    outputIndex: 2,
    status: "pending",
    mediaType: "image",
  });
});

test("readGenerationBinding derives a pending binding from legacy generating meta", () => {
  const binding = readGenerationBinding({
    source: "generating",
    taskId: "task-legacy",
    mediaType: "video",
  });

  assert.deepEqual(binding, {
    version: 1,
    taskId: "task-legacy",
    outputIndex: 0,
    status: "pending",
    mediaType: "video",
  });
});

test("writeGenerationBinding stores the binding under meta.generation without mutating siblings", () => {
  const nextMeta = writeGenerationBinding(
    {
      source: "generating",
      prompt: "hello",
    },
    {
      version: 1,
      taskId: "task-write",
      outputIndex: 1,
      status: "pending",
      mediaType: "image",
    },
  );

  assert.deepEqual(nextMeta, {
    source: "generating",
    prompt: "hello",
    generation: {
      version: 1,
      taskId: "task-write",
      outputIndex: 1,
      status: "pending",
      mediaType: "image",
    },
  });
});

test("sanitizeSerializableMeta keeps nested generation objects and strips undefined leaves", () => {
  const sanitized = sanitizeSerializableMeta({
    source: "generating",
    generation: {
      version: 1,
      taskId: "task-sanitize",
      outputIndex: 0,
      status: "pending",
      mediaType: "image",
      mediaId: undefined,
    },
    prompt: undefined,
  });

  assert.deepEqual(sanitized, {
    source: "generating",
    generation: {
      version: 1,
      taskId: "task-sanitize",
      outputIndex: 0,
      status: "pending",
      mediaType: "image",
    },
  });
});

test("readGenerationBinding returns null for generating shape without taskId (inpaint)", () => {
  const result = readGenerationBinding({
    source: "generating",
    modelId: "inpaint",
    prompt: "fix background",
  });
  assert.equal(result, null);
});

test("readGenerationBinding fails closed on malformed generation payloads", () => {
  const binding = readGenerationBinding({
    source: "generating",
    generation: {
      version: 1,
      taskId: 123,
      outputIndex: "0",
      status: "pending",
      mediaType: "image",
    },
  });

  assert.equal(binding, null);
});
