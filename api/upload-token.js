import { randomUUID } from "node:crypto";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { protect } from "../lib/admin.js";
import { modules, maxBytes, validTitle, uploadPath } from "../public/config.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).end();
  if (!protect(req, res)) return;
  const { module, title, size, filename } = req.body || {};
  if (
    !modules.includes(module) ||
    !validTitle(title) ||
    !validTitle(filename) ||
    !filename.toLowerCase().endsWith(".pdf") ||
    !Number.isSafeInteger(size) ||
    size < 5 ||
    size > maxBytes
  )
    return res
      .status(400)
      .json({
        error:
          "Vérifiez le fichier PDF, son titre et sa taille (100 Mo maximum).",
      });
  const uploadId = randomUUID(),
    pathname = uploadPath(uploadId, filename);
  try {
    const token = await generateClientTokenFromReadWriteToken({
      pathname,
      allowedContentTypes: ["application/pdf"],
      maximumSizeInBytes: size,
      validUntil: Date.now() + 3600000,
      allowOverwrite: false,
      addRandomSuffix: false,
    });
    return res.json({ pathname, uploadId, token });
  } catch {
    return res
      .status(503)
      .json({ error: "Autorisation de dépôt indisponible." });
  }
}
