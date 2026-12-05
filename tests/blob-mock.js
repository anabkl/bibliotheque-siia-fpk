/* In-memory adapter for isolated integration tests. Never imported by application code. */
import { randomUUID } from "node:crypto";
export class BlobNotFoundError extends Error {}
const store = new Map();
const origin = "http://127.0.0.1:4178/files/";
export async function put(path, body, options) {
  const old = store.get(path);
  if (
    old &&
    (options.ifMatch ? old.etag !== options.ifMatch : !options.allowOverwrite)
  )
    throw Error("precondition failed");
  const data = Buffer.from(body),
    row = {
      pathname: path,
      url: origin + encodeURIComponent(path),
      size: data.length,
      contentType: options.contentType,
      uploadedAt: new Date(),
      etag: randomUUID(),
      data,
    };
  store.set(path, row);
  return row;
}
export async function list({ prefix }) {
  return {
    blobs: [...store.values()].filter((x) => x.pathname.startsWith(prefix)),
    hasMore: false,
  };
}
export async function head(path) {
  const row = store.get(path);
  if (!row) throw new BlobNotFoundError();
  return row;
}
export async function get(path) {
  const row = store.get(
    path.startsWith(origin)
      ? decodeURIComponent(new URL(path).pathname.slice(7))
      : path,
  );
  return row
    ? { blob: row, stream: new Response(row.data).body, statusCode: 200 }
    : null;
}
export async function del(paths) {
  for (const p of paths) store.delete(p);
}
