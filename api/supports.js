import { head, del } from "@vercel/blob";
import { protect } from "../lib/admin.js";
import { snapshot, save, documents, visible, problem } from "../lib/catalog.js";
import {
  modules,
  validTitle,
  uuid,
  maxBytes,
  uploadPath,
} from "../public/config.js";

function check(condition, message = "Paramètres invalides.", status = 400) {
  if (!condition) throw problem(status, message);
}
async function verifiedFile(id, filename) {
  check(uuid(id));
  const path = uploadPath(id, filename),
    blob = await head(path);
  check(
    blob.pathname === path &&
      blob.contentType === "application/pdf" &&
      blob.size <= maxBytes,
  );
  const response = await fetch(blob.url, {
    headers: { Range: "bytes=0-4" },
    signal: AbortSignal.timeout(15000),
  });
  check(response.ok, "Le fichier est indisponible.", 422);
  const reader = response.body.getReader();
  let bytes = Buffer.alloc(0);
  try {
    while (bytes.length < 5) {
      const part = await reader.read();
      if (part.done) break;
      bytes = Buffer.concat([
        bytes,
        Buffer.from(part.value.subarray(0, 5 - bytes.length)),
      ]);
    }
  } finally {
    await reader.cancel();
  }
  check(bytes.toString() === "%PDF-", "Signature PDF invalide.", 422);
  const tail = await fetch(blob.url, {
    headers: { Range: "bytes=-2048" },
    signal: AbortSignal.timeout(30000),
  });
  check(tail.ok && tail.body, "Lecture du PDF interrompue.", 422);
  const tailReader = tail.body.getReader();
  let ending = Buffer.alloc(0);
  try {
    while (true) {
      const part = await tailReader.read();
      if (part.done) break;
      ending = Buffer.concat([
        ending,
        Buffer.from(part.value.slice(-2048)),
      ]).subarray(-2048);
    }
  } finally {
    await tailReader.cancel();
  }
  check(ending.includes(Buffer.from("%%EOF")), "Le PDF semble incomplet.", 422);
  return { path, url: blob.url, size: blob.size };
}
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (!["GET", "POST"].includes(req.method)) return res.status(405).end();
    if (req.method === "POST" && !protect(req, res)) return;
    const state = await snapshot(),
      items = await documents(state);
    if (req.method === "GET")
      return res.json(items.filter((x) => !x.deleted).map(visible));
    const { action, id, version, title, module, uploadId, filename, targets } =
      req.body || {};
    const current = items.find((x) => x.id === id);
    if (action === "trash")
      return res.json(
        items
          .filter((x) => x.deleted)
          .map((x) => ({
            ...visible(x),
            deleted: x.deleted,
            purging: !!x.purging,
          })),
      );
    const now = new Date().toISOString();
    if (action === "delete") {
      check(
        Array.isArray(targets) && targets.length > 0 && targets.length <= 500,
      );
      for (const target of targets) {
        const item = items.find((x) => x.id === target.id);
        check(
          item && !item.deleted && item.version === target.version,
          "La sélection a changé. Actualisez la liste.",
          409,
        );
        state.docs[item.id] = {
          ...item,
          deleted: now,
          version: item.version + 1,
        };
      }
    } else if (action === "publish" || action === "replace") {
      check(
        validTitle(filename) &&
          filename.toLowerCase().endsWith(".pdf") &&
          uuid(uploadId),
      );
      const used = items.find((x) => x.path === uploadPath(uploadId, filename));
      if (
        used &&
        used.id === (action === "publish" ? uploadId : id) &&
        !used.deleted
      )
        return res.json(visible(used));
      check(
        !used &&
          !items.some((x) =>
            x.previous?.includes(uploadPath(uploadId, filename)),
          ) &&
          !state.docs[uploadId],
        "Dépôt déjà utilisé.",
        409,
      );
      if (action === "publish")
        check(validTitle(title) && modules.includes(module));
      else
        check(
          current && !current.deleted && current.version === version,
          "Le document a changé.",
          409,
        );
      const file = await verifiedFile(uploadId, filename);
      const row =
        action === "publish"
          ? {
              id: uploadId,
              title: title.trim(),
              module,
              created: now,
              version: 1,
            }
          : {
              ...current,
              previous: [...(current.previous || []), current.path],
              version: current.version + 1,
            };
      Object.assign(row, file, { filename, updated: now });
      state.docs[row.id] = row;
      await save(state);
      return res.json(visible(row));
    } else {
      check(
        current && current.version === version,
        "Document modifié ou indisponible.",
        409,
      );
      const row = { ...current, version: version + 1, updated: now };
      if (action === "rename") {
        check(!row.deleted && validTitle(title));
        row.title = title.trim();
      } else if (action === "move") {
        check(!row.deleted && modules.includes(module));
        row.module = module;
      } else if (action === "restore") {
        check(
          row.deleted &&
            !row.purging &&
            Date.now() - Date.parse(row.deleted) <= 30 * 86400000,
          "La période de restauration de 30 jours est écoulée.",
        );
        delete row.deleted;
      } else if (action === "purge") {
        check(row.deleted);
        row.purging = true;
        state.docs[id] = row;
        await save(state);
        await del([...new Set([row.path, ...(row.previous || [])])]);
        const fresh = await snapshot();
        fresh.docs[id] = { purged: true };
        await save(fresh);
        return res.json({ ok: true });
      } else throw problem(400, "Opération inconnue.");
      state.docs[id] = row;
    }
    await save(state);
    return res.json({ ok: true });
  } catch (err) {
    res
      .status(err.status || 503)
      .json({
        error: err.status
          ? err.message
          : "Bibliothèque indisponible. Veuillez réessayer.",
      });
  }
}
