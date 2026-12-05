import { randomUUID } from "node:crypto";
import { protect } from "../lib/admin.js";
import { snapshot, save, calendar, problem } from "../lib/catalog.js";
import { validDay, validTitle } from "../public/config.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (!["GET", "POST"].includes(req.method)) return res.status(405).end();
    if (req.method === "POST" && !protect(req, res)) return;
    const state = await snapshot(),
      rows = await calendar(state);
    if (req.method === "GET") return res.json(rows);
    const { action = "add", id, version, date, title } = req.body || {};
    if (!["add", "edit", "delete"].includes(action))
      throw problem(400, "Opération inconnue.");
    if (action !== "delete" && (!validDay(date) || !validTitle(title)))
      throw problem(400, "Vérifiez la date et le titre.");
    const old = rows.find((x) => x.id === id);
    if (action !== "add" && (!old || old.version !== version))
      throw problem(409, "Cette date a changé.");
    const row =
      action === "delete"
        ? { id, deleted: true }
        : {
            id: action === "add" ? randomUUID() : id,
            date,
            title: title.trim(),
            version: (old?.version || 0) + 1,
          };
    state.dates[row.id] = row;
    await save(state);
    res.json(row);
  } catch (err) {
    res
      .status(err.status || 503)
      .json({ error: err.status ? err.message : "Calendrier indisponible." });
  }
}
