import { register } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
register("./loader.mjs", import.meta.url);
const { default: supports } = await import("../api/supports.js");
const { default: dates } = await import("../api/dates.js");
const { default: token } = await import("../api/upload-token.js");
const { put } = await import("./blob-mock.js");
const { modules } = await import("../public/config.js");
const { uniqueName, archive } = await import("../src/archive.js");
import { unzipSync } from "fflate";
const key = randomUUID();
process.env.LIBRARY_ADMIN_KEY = key;
process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_TestStore12345678_fake";
const blobs = new Map();
globalThis.fetch = async (url) =>
  blobs.has(url)
    ? new Response(blobs.get(url))
    : new Response("", { status: 404 });
async function call(fn, body, credential = key) {
  const req = {
    body,
    method: body ? "POST" : "GET",
    headers: credential ? { authorization: "Bearer " + credential } : {},
  };
  let status = 200,
    data;
  await fn(req, {
    setHeader() {},
    status(n) {
      status = n;
      return this;
    },
    json(x) {
      data = x;
    },
    end() {},
  });
  return { status, data };
}
const PDF = Buffer.from("%PDF-1.4\n% synthetic test fixture\n%%EOF");
async function stage(contents = PDF, name = "Notes.pdf") {
  const id = randomUUID();
  const b = await put("uploads/" + id + "/" + name, contents, {
    contentType: "application/pdf",
  });
  blobs.set(b.url, contents);
  return id;
}
test("legacy import, authorisation, 12 uploads, concurrent metadata, full document and date lifecycle", async () => {
  const legacy = await put("supports/Anglais/old/Notes.pdf", PDF, {
    contentType: "application/pdf",
  });
  blobs.set(legacy.url, PDF);
  assert.equal((await call(supports)).data.length, 1);
  for (const k of [null, "incorrect"])
    for (const fn of [supports, dates, token])
      assert.equal((await call(fn, { action: "delete" }, k)).status, 403);
  const info = { module: modules[0], filename: "Notes.pdf", title: "Notes" };
  for (const size of [101 * 1024 ** 2, -1])
    assert.equal((await call(token, { ...info, size })).status, 400);
  assert.equal(
    (await call(token, { ...info, filename: "../test.pdf", size: 10 })).status,
    400,
  );
  assert.equal(
    (await call(token, { ...info, size: 100 * 1024 ** 2 })).status,
    200,
  );
  let first;
  for (let i = 0; i < 12; i++) {
    const contents =
      i === 0
        ? Buffer.concat([
            PDF,
            Buffer.alloc(4 * 1024 ** 2),
            Buffer.from("%%EOF"),
          ])
        : PDF;
    const uploadId = await stage(contents);
    const result = await call(supports, {
      action: "publish",
      uploadId,
      ...info,
    });
    assert.equal(result.status, 200);
    first ||= result.data;
  }
  assert.equal((await call(supports)).data.length, 13);
  const row = (await call(supports)).data.find((x) => x.id === first.id);
  const zip = await archive(
    [row, { ...row, filename: "Notes.pdf" }],
    "notes",
    new AbortController().signal,
    () => {},
  );
  const content = unzipSync(new Uint8Array(await zip.arrayBuffer()));
  assert.deepEqual(Object.keys(content), ["Notes.pdf", "Notes (2).pdf"]);
  assert.equal(content["Notes.pdf"].length, row.size);
  await assert.rejects(
    archive(
      [{ ...row, size: 150 * 1024 ** 2 }],
      "bad",
      new AbortController().signal,
      () => {},
    ),
  );
  await assert.rejects(
    archive(
      [{ ...row, url: "missing" }],
      "bad",
      new AbortController().signal,
      () => {},
    ),
  );
  const op = (action, extra = {}) =>
    call(supports, { id: first.id, version: first.version, action, ...extra });
  assert.equal(
    (
      await op("replace", {
        uploadId: await stage(Buffer.from("WRONG"), "bad.pdf"),
        filename: "bad.pdf",
      })
    ).status,
    422,
  );
  assert.equal((await op("rename", { title: "Renamed" })).status, 200);
  assert.equal((await op("move", { module: modules[1] })).status, 409);
  first.version++;
  assert.equal((await op("move", { module: modules[1] })).status, 200);
  first.version++;
  first = (
    await op("replace", {
      uploadId: await stage(PDF, "Updated.pdf"),
      filename: "Updated.pdf",
    })
  ).data;
  const targets = [{ id: first.id, version: first.version }];
  assert.equal(
    (
      await call(supports, {
        action: "delete",
        targets: [...targets, { id: "missing", version: 0 }],
      })
    ).status,
    409,
  );
  assert.equal(
    (await call(supports, { action: "delete", targets })).status,
    200,
  );
  first.version++;
  assert.ok(!(await call(supports)).data.some((x) => x.id === first.id));
  assert.equal((await call(supports, { action: "trash" })).data.length, 1);
  assert.equal((await op("restore")).status, 200);
  first.version++;
  targets[0].version = first.version;
  await call(supports, { action: "delete", targets });
  first.version++;
  assert.equal((await op("purge")).status, 200);
  assert.equal((await call(supports, { action: "trash" })).data.length, 0);
  assert.equal((await call(dates)).data.length, 2);
  let event = (
    await call(dates, { action: "add", title: "Test", date: "2026-12-15" })
  ).data;
  event = (await call(dates, { ...event, action: "edit", date: "2026-12-14" }))
    .data;
  assert.equal(event.date, "2026-12-14");
  assert.equal((await call(dates, { ...event, action: "delete" })).status, 200);
  assert.equal((await call(dates)).data.length, 2);
  assert.equal(
    (await call(dates, { title: "Invalid", date: "2026-02-31" })).status,
    400,
  );
});
