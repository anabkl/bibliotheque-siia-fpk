import { el, make, button, bytes, field, api } from "./ui.js";
import { validTitle, modules, maxBytes, fold } from "./config.js";
export async function transfer(file, info, key, progress, signal) {
  if (
    !file ||
    file.size > maxBytes ||
    !file.name.toLowerCase().endsWith(".pdf") ||
    (file.type && file.type !== "application/pdf") ||
    (await file.slice(0, 5).text()) !== "%PDF-"
  )
    throw Error("Choisissez un PDF valide de 100 Mo maximum.");
  const { uploadId, pathname, token } = await api(
    "upload-token",
    {
      module: info.module,
      title: info.title,
      filename: file.name,
      size: file.size,
    },
    key,
  );
  const { put } = await import("/blob-client.js");
  await put(pathname, file, {
    access: "public",
    contentType: "application/pdf",
    token,
    multipart: file.size > 8 * 1024 * 1024,
    abortSignal: signal,
    onUploadProgress: ({ percentage }) => progress(percentage),
  });
  return uploadId;
}
export function setupUpload(getDocs, onComplete) {
  let queue = [],
    controller;
  for (const m of modules) el("mod").append(make("option", m));
  function add(files) {
    for (const file of files)
      queue.push({
        file,
        title: file.name.replace(/\.pdf$/i, "").slice(0, 100),
        pct: 0,
        status: "En attente",
        choice: "skip",
      });
    paint();
    el("file").value = "";
  }
  function duplicate(item) {
    const same = getDocs().filter(
      (x) =>
        x.module === el("mod").value &&
        fold(x.filename) === fold(item.file.name),
    );
    return same.find((x) => x.size === item.file.size) || same[0];
  }
  function paint() {
    el("queue").replaceChildren();
    el("queue-total").textContent =
      queue.length +
      " fichier(s) · " +
      bytes(queue.reduce((n, x) => n + x.file.size, 0)) +
      " · " +
      queue.filter((x) => x.done).length +
      " traité(s)";
    for (const x of queue) {
      const wrap = make("article"),
        input = make("input", "", {
          value: x.title,
          maxLength: 100,
          required: true,
          disabled: !!controller || x.done,
        });
      input.oninput = () => (x.title = input.value.trim());
      wrap.append(field(x.file.name + " · " + bytes(x.file.size), input));
      if (duplicate(x) && !x.done) {
        const select = make("select");
        for (const [v, t] of [
          ["skip", "Ignorer"],
          ["replace", "Remplacer"],
          ["add", "Ajouter quand même"],
        ])
          select.append(make("option", t, { value: v }));
        select.value = x.choice;
        select.disabled = !!controller;
        select.onchange = () => (x.choice = select.value);
        wrap.append(
          field(
            "Ce document existe déjà. " +
              (duplicate(x).size === x.file.size
                ? "Même nom et même taille."
                : "Même nom, taille différente."),
            select,
          ),
        );
      }
      x.bar = make("progress", "", { max: 100, value: x.pct });
      x.bar.setAttribute("aria-label", "Progression de " + x.file.name);
      x.message = make("small", x.status);
      wrap.append(x.bar, x.message);
      if (!controller && !x.done)
        wrap.append(
          button("Retirer", () => {
            queue = queue.filter((i) => i !== x);
            paint();
          }),
        );
      el("queue").append(wrap);
    }
  }
  el("mod").onchange = paint;
  el("file").required = false;
  el("file").onchange = () => add(el("file").files);
  el("dialog").ondragover = (e) => e.preventDefault();
  el("dialog").ondrop = (e) => {
    e.preventDefault();
    if (!controller) add(e.dataTransfer.files);
  };
  el("close").onclick = () => {
    if (!controller) el("dialog").close();
  };
  el("dialog").oncancel = (e) => {
    if (controller) e.preventDefault();
  };
  el("dialog").onclose = () => (el("secret").value = "");
  el("stop-upload").onclick = () => controller?.abort();
  el("publish").onsubmit = async (e) => {
    e.preventDefault();
    if (controller) return;
    if (!queue.length) {
      el("msg").textContent = "Sélectionnez au moins un PDF.";
      return;
    }
    const key = el("secret").value;
    el("secret").value = "";
    const mod = el("mod").value;
    controller = new AbortController();
    el("stop-upload").hidden = false;
    for (const id of ["mod", "file", "save", "close", "secret"])
      el(id).disabled = true;
    paint();
    let failed = 0;
    try {
      for (const [i, x] of queue.entries()) {
        if (x.done) continue;
        if (controller.signal.aborted) break;
        try {
          if (!validTitle(x.title)) throw Error("Titre invalide.");
          const match = duplicate(x);
          if (match && x.choice === "skip") {
            x.done = true;
            x.status = "Ignoré";
            continue;
          }
          el("msg").textContent = "Fichier " + (i + 1) + " sur " + queue.length;
          x.message.textContent = "Transfert…";
          x.uploadId ||= await transfer(
            x.file,
            { module: mod, title: x.title },
            key,
            (p) => {
              x.bar.value = x.pct = p;
            },
            controller.signal,
          );
          const row = await api(
            "supports",
            {
              action: match && x.choice === "replace" ? "replace" : "publish",
              id: match?.id,
              version: match?.version,
              module: mod,
              title: x.title,
              filename: x.file.name,
              uploadId: x.uploadId,
            },
            key,
          );
          x.done = true;
          x.status = "Publié";
          onComplete(row);
        } catch (err) {
          failed++;
          x.status = controller.signal.aborted ? "Interrompu" : err.message;
          if (
            controller.signal.aborted ||
            err.message.includes("administrateur")
          )
            break;
        } finally {
          x.message.textContent = x.status;
        }
      }
      if (queue.every((x) => x.done)) {
        queue = [];
        el("dialog").close();
        el("info").textContent = "Dépôt terminé.";
      } else
        el("msg").textContent = failed
          ? "Dépôt incomplet. Vérifiez les messages et relancez les fichiers en attente."
          : "Transfert interrompu.";
    } finally {
      controller = null;
      el("stop-upload").hidden = true;
      for (const id of ["mod", "file", "save", "close", "secret"])
        el(id).disabled = false;
      paint();
    }
  };
  return (module) => {
    el("mod").value = module || modules[0];
    paint();
    el("msg").textContent = "";
    el("dialog").showModal();
  };
}
