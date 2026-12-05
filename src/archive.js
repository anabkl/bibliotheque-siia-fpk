import { Zip, ZipPassThrough } from "fflate";
import { archiveLimit, fold } from "../public/config.js";
export function uniqueName(name, used) {
  const base =
    (name || "Document.pdf")
      .replace(/\.pdf$/i, "")
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_")
      .replace(/^\.+|[. ]+$/g, "")
      .slice(0, 120) || "Document";
  let n = 1,
    candidate = base + ".pdf";
  while (used.has(fold(candidate))) candidate = base + " (" + ++n + ").pdf";
  used.add(fold(candidate));
  return candidate;
}
export async function archive(rows, label, signal, progress) {
  const total = rows.reduce((a, x) => a + x.size, 0);
  if (total > archiveLimit)
    throw Error(
      "Cette archive dépasse 128 Mo. Téléchargez une sélection plus petite ou les PDF individuellement.",
    );
  const chunks = [],
    used = new Set();
  let length = 0,
    received = 0;
  const zip = new Zip((err, bytes) => {
    if (err) throw err;
    chunks.push(bytes);
    length += bytes.length;
  });
  try {
    for (const [i, row] of rows.entries()) {
      signal.throwIfAborted();
      progress(i, rows.length, received, total);
      const res = await fetch(row.url, { signal });
      if (!res.ok || !res.body)
        throw Error("Fichier indisponible : " + row.title);
      const entry = new ZipPassThrough(uniqueName(row.filename, used));
      zip.add(entry);
      const reader = res.body.getReader();
      let size = 0,
        signature = "";
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        size += part.value.length;
        received += part.value.length;
        if (received > archiveLimit) throw Error("Archive trop volumineuse.");
        if (signature.length < 5)
          signature += String.fromCharCode(
            ...part.value.slice(0, 5 - signature.length),
          );
        entry.push(part.value);
        progress(i, rows.length, received, total);
      }
      if (signature !== "%PDF-" || size !== row.size)
        throw Error("PDF incomplet : " + row.title);
      entry.push(new Uint8Array(), true);
      progress(i + 1, rows.length, received, total);
    }
    zip.end();
    return new Blob(chunks, { type: "application/zip" });
  } finally {
    zip.terminate();
  }
}
