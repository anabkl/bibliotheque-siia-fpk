import { get, head, list, put, BlobNotFoundError } from "@vercel/blob";
import {
  createHash,
  createCipheriv,
  createDecipheriv,
  randomBytes,
} from "node:crypto";
export const digest = (s) => createHash("sha256").update(s).digest("hex");
const indexPath = "folio-v2/catalog.bin";
function key() {
  return createHash("sha256")
    .update("folio-index-v2:" + process.env.LIBRARY_ADMIN_KEY)
    .digest();
}
function pack(value) {
  const iv = randomBytes(12),
    enc = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([enc.update(JSON.stringify(value)), enc.final()]);
  return Buffer.concat([iv, enc.getAuthTag(), data]);
}
function unpack(buffer) {
  const dec = createDecipheriv("aes-256-gcm", key(), buffer.subarray(0, 12));
  dec.setAuthTag(buffer.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([dec.update(buffer.subarray(28)), dec.final()]),
  );
}
export async function listing(prefix) {
  const rows = [];
  let cursor;
  do {
    const page = await list({ prefix, cursor });
    rows.push(...page.blobs);
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return rows;
}
export async function snapshot() {
  let latest;
  try {
    latest = await head(indexPath);
  } catch (err) {
    if (err instanceof BlobNotFoundError)
      return { docs: {}, dates: {}, etag: null };
    throw err;
  }
  const versioned = new URL(latest.url);
  versioned.searchParams.set("revision", latest.etag);
  const blob = await get(versioned.href, { access: "public", useCache: false });
  if (!blob) throw problem(503, "Catalogue temporairement indisponible.");
  return {
    ...unpack(Buffer.from(await new Response(blob.stream).arrayBuffer())),
    etag: blob.blob.etag,
  };
}
export async function save({ docs, dates, etag }) {
  try {
    await put(indexPath, pack({ docs, dates }), {
      access: "public",
      contentType: "application/octet-stream",
      addRandomSuffix: false,
      ...(etag ? { ifMatch: etag } : { allowOverwrite: false }),
    });
  } catch (err) {
    if (
      /exist|precondition|condition.*fail|etag/i.test(
        err.name + " " + err.message,
      )
    )
      throw problem(409, "La bibliothèque a changé. Actualisez et réessayez.");
    throw err;
  }
}
export const problem = (status, message) =>
  Object.assign(new Error(message), { status });
export function legacy(blob) {
  const [, module, , file] = blob.pathname.split("/");
  if (!file) return null;
  const filename = decodeURIComponent(file);
  return {
    id: digest(blob.pathname),
    module: decodeURIComponent(module),
    filename,
    title: filename.replace(/\.pdf$/i, ""),
    size: blob.size,
    created: new Date(blob.uploadedAt).toISOString(),
    url: blob.url,
    path: blob.pathname,
    version: 0,
  };
}
export async function documents(state) {
  const rows = new Map(
    (await listing("supports/"))
      .map(legacy)
      .filter(Boolean)
      .map((x) => [x.id, x]),
  );
  for (const [id, row] of Object.entries(state.docs)) {
    if (row.purged) rows.delete(id);
    else rows.set(id, row);
  }
  return [...rows.values()];
}
export function visible({ path, previous, deleted, purging, ...row }) {
  return { ...row, downloadUrl: row.url + "?download=1" };
}
export const seeds = [
  { date: "2026-12-16", title: "Date limite de remise des TP de statistique" },
  { date: "2026-12-23", title: "Examen de statistique" },
];
export async function calendar(state) {
  const rows = new Map();
  const insert = (x) => {
    const id = digest(x.date + "|" + x.title);
    rows.set(id, { ...x, id, version: 0 });
  };
  seeds.forEach(insert);
  for (const blob of await listing("dates/")) {
    const [, date, title] = blob.pathname.split("/");
    insert({ date, title: Buffer.from(title, "base64url").toString() });
  }
  for (const [id, x] of Object.entries(state.dates)) {
    if (x.deleted) rows.delete(id);
    else rows.set(id, x);
  }
  return [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));
}
