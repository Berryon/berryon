import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { uploadBrandManual } from "./upload-brand-manual";

const file = new File(["original"], "manual.pdf");
const target = { relayUrl: "https://relay.test/key", uploadKey: "key" };
const missing = { status: 400, code: "BRAND_MANUAL_UPLOAD_MISSING" };

test("successful relay sends the unchanged PDF and parses only by key", async () => {
  const parse = mock.fn(async (_source: unknown) => "result");
  const prepare = mock.fn(async (_size: number) => target);
  const put = mock.fn(async (_url: string, _body: Blob, _options: unknown) => true);
  assert.equal(await uploadBrandManual(file, prepare, parse, put), "result");
  assert.deepEqual(prepare.mock.calls[0].arguments, [file.size]);
  assert.deepEqual(put.mock.calls[0].arguments, [
    target.relayUrl,
    file,
    { contentType: "application/pdf" },
  ]);
  assert.equal(put.mock.calls[0].arguments[1], file);
  assert.deepEqual(
    parse.mock.calls.map((c) => c.arguments),
    [[{ uploadKey: "key" }]],
  );
});

test("failed or incomplete preparation and failed PUT use the original file once", async () => {
  for (const reply of [{}, { uploadKey: "key" }, { relayUrl: "url" }, null, target]) {
    const put = mock.fn(async () => false);
    const prepare = async () => {
      if (!reply) throw new Error("offline");
      return reply;
    };
    const parse = mock.fn(async (_source: unknown) => "ok");
    await uploadBrandManual(file, prepare, parse, put);
    assert.equal(put.mock.callCount(), Number(reply === target));
    assert.deepEqual(
      parse.mock.calls.map((c) => c.arguments),
      [[{ file }]],
    );
  }
});

test("only a missing upload before parsing permits one multipart retry", async () => {
  for (const error of [
    missing,
    { ...missing, status: 500 },
    { status: 400, code: "BAD_REQUEST" },
    { status: 402 },
    new Error("lost reply"),
  ]) {
    const parse = mock.fn(async (_source: unknown) => {
      throw error;
    });
    await assert.rejects(
      uploadBrandManual(
        file,
        async () => target,
        parse,
        async () => true,
      ),
      (e) => e === error,
    );
    const calls = parse.mock.calls.map((c) => c.arguments);
    assert.deepEqual(
      calls,
      error === missing ? [[{ uploadKey: "key" }], [{ file }]] : [[{ uploadKey: "key" }]],
    );
  }
});

test("cancelling a relay PUT never submits a parse", async () => {
  const parse = mock.fn(async () => "unexpected");
  await assert.rejects(
    uploadBrandManual(
      file,
      async () => target,
      parse,
      async () => {
        throw new DOMException("aborted", "AbortError");
      },
    ),
    { name: "AbortError" },
  );
  assert.equal(parse.mock.callCount(), 0);
});
