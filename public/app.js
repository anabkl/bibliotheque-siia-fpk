import {
  el,
  make,
  button,
  link,
  bytes,
  sum,
  day,
  field,
  api,
  sheet,
  ask,
} from "./ui.js";
import { modules, fold } from "./config.js";
import { paint } from "./art.js";
import { setupUpload, transfer } from "./uploads.js";
import { preview } from "./viewer.js";

let docs = [],
  active = "",
  selected = new Set(),
  events = [];
const sorters = {
  recent: (a, b) => b.created.localeCompare(a.created),
  old: (a, b) => a.created.localeCompare(b.created),
  az: (a, b) => a.title.localeCompare(b.title, "fr"),
  za: (a, b) => b.title.localeCompare(a.title, "fr"),
  big: (a, b) => b.size - a.size,
  small: (a, b) => a.size - b.size,
};
const summary = (rows) => rows.length + " PDF · " + bytes(sum(rows));
function visibleRows() {
  const terms = fold(el("query").value.trim()).split(/\s+/);
  return docs
    .filter((x) => {
      const words = fold(
        [
          x.module,
          x.title,
          x.filename,
          x.module === modules[0] ? "Oracle" : "",
        ].join(" "),
      );
      return (
        (!active || x.module === active) &&
        terms.every((q) => words.includes(q))
      );
    })
    .sort(sorters[el("sort").value]);
}
function chooseModule(module) {
  active = module;
  selected.clear();
  el("query").value = "";
  render();
  el("supports").scrollIntoView();
}
function renderCards() {
  el("cards").replaceChildren();
  el("stats").textContent = modules.length + " modules · " + summary(docs);
  for (const [i, m] of modules.entries()) {
    const rows = docs.filter((x) => x.module === m),
      card = button("", () => chooseModule(m)),
      art = make("div"),
      canvas = make("canvas");
    art.className = "art";
    art.append(canvas);
    card.className = "card";
    card.setAttribute("aria-pressed", String(active === m));
    card.append(art, make("strong", m), make("small", summary(rows)));
    const group = make("div");
    group.className = "module-card";
    const download = button("Télécharger le module (.zip)", () =>
      zipRows(
        docs.filter((x) => x.module === m),
        m,
      ),
    );
    download.disabled = !rows.length;
    download.className = "module-download";
    group.append(card, download);
    el("cards").append(group);
    paint(canvas, false, i);
  }
}
function selection() {
  const rows = visibleRows(),
    ids = new Set(rows.map((x) => x.id));
  selected = new Set([...selected].filter((x) => ids.has(x)));
  const picked = rows.filter((x) => selected.has(x.id));
  el("selection").hidden = !picked.length;
  el("selcount").textContent = summary(picked);
  el("all").textContent =
    rows.length && rows.every((x) => selected.has(x.id))
      ? "Tout désélectionner"
      : "Tout sélectionner";
  el("all").disabled = !rows.length;
}
function renderList() {
  const rows = visibleRows();
  el("heading").textContent = active || "Tous les supports";
  el("reset").hidden = !active;
  el("modulezip").hidden = !active;
  el("modulezip").disabled = !docs.some((x) => x.module === active);
  el("matches").textContent = summary(rows);
  el("list").replaceChildren();
  selection();
  for (const row of rows) {
    const node = make("article"),
      box = make("input", "", {
        type: "checkbox",
        checked: selected.has(row.id),
      }),
      icon = make("span", "PDF"),
      text = make("div"),
      actions = make("div");
    node.className = "row";
    box.setAttribute("aria-label", "Sélectionner " + row.title);
    box.onchange = () => {
      box.checked ? selected.add(row.id) : selected.delete(row.id);
      selection();
    };
    icon.className = "fileicon";
    text.append(
      make("strong", row.title),
      make(
        "small",
        [active ? "" : row.module, bytes(row.size), day(row.created)]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    actions.className = "tools";
    const more = button("•••", () => options(row));
    more.setAttribute("aria-label", "Options pour " + row.title);
    actions.append(
      button("Voir le PDF", () => preview(row)),
      link("Télécharger", row.downloadUrl),
      more,
    );
    node.append(box, icon, text, actions);
    el("list").append(node);
  }
  if (!rows.length)
    el("list").append(
      make(
        "p",
        el("query").value
          ? "Aucun résultat trouvé."
          : "Aucun document disponible dans ce module.",
      ),
    );
}
function render() {
  renderCards();
  renderList();
}
async function refresh() {
  docs = await api("supports");
  render();
}
function upsert(row) {
  docs = [row, ...docs.filter((x) => x.id !== row.id)];
  render();
}
const openUpload = setupUpload(() => docs, upsert);
el("admin").onclick = () => openUpload(active);
el("reset").onclick = () => chooseModule("");
el("query").oninput = () => {
  selected.clear();
  renderList();
};
el("sort").onchange = renderList;
el("all").onclick = () => {
  const rows = visibleRows();
  selected = rows.every((x) => selected.has(x.id))
    ? new Set()
    : new Set(rows.map((x) => x.id));
  renderList();
};
function share(row) {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set("document", row.id);
  url.hash = "supports";
  const task = navigator.share
    ? navigator.share({ title: row.title, url: url.href })
    : navigator.clipboard.writeText(url.href);
  task
    .then(() => {
      el("sheet").close();
      el("info").textContent = navigator.share
        ? "Partage terminé."
        : "Lien copié.";
    })
    .catch((err) => {
      if (err.name !== "AbortError")
        sheet("Lien du document", [
          make("input", "", { readOnly: true, value: url.href }),
        ]);
    });
}
function deletion(rows) {
  ask(
    rows.length === 1 ? "Supprimer ce document ?" : "Supprimer la sélection ?",
    [
      make(
        "p",
        summary(rows) + " · Les documents seront déplacés dans la corbeille.",
      ),
      make("p", rows.map((x) => x.title + " (" + x.module + ")").join(" · ")),
    ],
    async (key) => {
      await api(
        "supports",
        {
          action: "delete",
          targets: rows.map(({ id, version }) => ({ id, version })),
        },
        key,
      );
      const ids = new Set(rows.map((x) => x.id));
      docs = docs.filter((x) => !ids.has(x.id));
      render();
      el("info").textContent = "Documents déplacés dans la corbeille.";
    },
    "Supprimer",
  );
}
function options(row) {
  const run = (fn) => () => {
    el("sheet").close();
    fn();
  };
  const mutate = (action, body, key) =>
    api("supports", { action, id: row.id, version: row.version, ...body }, key);
  sheet(row.title, [
    button("Partager / Copier le lien", () => share(row)),
    button(
      "Renommer",
      run(() => {
        const name = make("input", "", {
          value: row.title,
          required: true,
          maxLength: 100,
        });
        ask(
          "Renommer le document",
          [make("p", row.title), field("Nouveau titre", name)],
          async (key) => {
            await mutate("rename", { title: name.value }, key);
            upsert({
              ...row,
              title: name.value.trim(),
              version: row.version + 1,
            });
          },
          "Enregistrer",
        );
      }),
    ),
    button(
      "Déplacer",
      run(() => {
        const selector = make("select");
        for (const m of modules.filter((m) => m !== row.module))
          selector.append(make("option", m));
        ask(
          "Déplacer le document",
          [
            make("p", row.title + " · " + row.module),
            field("Module de destination", selector),
          ],
          async (key) => {
            await mutate("move", { module: selector.value }, key);
            upsert({
              ...row,
              module: selector.value,
              version: row.version + 1,
            });
          },
          "Déplacer",
        );
      }),
    ),
    button(
      "Remplacer le fichier",
      run(() => {
        const input = make("input", "", {
          type: "file",
          accept: ".pdf,application/pdf",
          required: true,
        });
        ask(
          "Remplacer le fichier",
          [make("p", row.title), field("Nouveau PDF", input)],
          async (key) => {
            const f = input.files[0],
              uploadId = await transfer(
                f,
                row,
                key,
                (p) => (el("action-status").textContent = Math.round(p) + " %"),
              );
            upsert(
              await mutate("replace", { uploadId, filename: f.name }, key),
            );
          },
          "Remplacer",
        );
      }),
    ),
    button(
      "Supprimer",
      run(() => deletion([row])),
    ),
  ]);
}
el("seldelete").onclick = () =>
  deletion(docs.filter((x) => selected.has(x.id)));
el("trash").onclick = () =>
  ask(
    "Consulter la corbeille",
    [
      make(
        "p",
        "Les PDF retirés peuvent être restaurés avant leur suppression définitive.",
      ),
    ],
    async (key) => {
      const rows = await api("supports", { action: "trash" }, key),
        nodes = [];
      for (const x of rows) {
        nodes.push(
          make("strong", x.title),
          make("small", x.module + " · " + day(x.deleted)),
        );
        for (const [action, label] of [
          ["restore", "Restaurer"],
          ["purge", "Supprimer définitivement"],
        ]) {
          if (
            action === "restore" &&
            (x.purging || Date.now() - Date.parse(x.deleted) > 30 * 86400000)
          )
            continue;
          nodes.push(
            button(label, () => {
              el("sheet").close();
              ask(
                label,
                [
                  make("p", x.title + " · " + bytes(x.size)),
                  make(
                    "p",
                    action === "purge"
                      ? "Le fichier et ses versions seront supprimés du stockage. Cette action est irréversible."
                      : "Le document redeviendra visible dans son module.",
                  ),
                ],
                async (k) => {
                  await api(
                    "supports",
                    { action, id: x.id, version: x.version },
                    k,
                  );
                  await refresh();
                  el("info").textContent = "Opération effectuée.";
                },
                label,
              );
            }),
          );
        }
      }
      sheet(
        "Corbeille",
        nodes.length ? nodes : [make("p", "La corbeille est vide.")],
      );
    },
    "Ouvrir",
  );
let zipAbort;
async function zipRows(rows, name) {
  if (!rows.length || zipAbort) return;
  zipAbort = new AbortController();
  el("zip-state").textContent =
    "Préparation de votre archive ZIP… " + summary(rows);
  el("zip-progress").value = 0;
  el("zip-close").textContent = "Annuler";
  el("zip").showModal();
  try {
    const { archive } = await import("/vendor/archive.js");
    const blob = await archive(
      rows,
      name,
      zipAbort.signal,
      (n, total, bytes, max) => {
        el("zip-state").textContent = n + " fichier(s) sur " + total;
        el("zip-progress").value = max ? (100 * bytes) / max : 0;
      },
    );
    const url = URL.createObjectURL(blob),
      a = link("Télécharger", url);
    a.download = fold(name).replace(/[^a-z0-9]+/g, "_") + "_SIIA.zip";
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    el("zip-state").textContent = "Votre archive est prête.";
  } catch (err) {
    el("zip-state").textContent = zipAbort.signal.aborted
      ? "Préparation annulée."
      : err.message;
  } finally {
    zipAbort = null;
    el("zip-close").textContent = "Fermer";
  }
}
el("zip-close").onclick = () =>
  zipAbort ? zipAbort.abort() : el("zip").close();
el("zip").oncancel = (e) => {
  if (zipAbort) {
    e.preventDefault();
    zipAbort.abort();
  }
};
el("selzip").onclick = () =>
  zipRows(
    docs.filter((x) => selected.has(x.id)),
    "Selection",
  );
el("modulezip").onclick = () =>
  zipRows(
    docs.filter((x) => x.module === active),
    active,
  );
function eventList() {
  el("events").replaceChildren();
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Africa/Casablanca",
  }).format(new Date());
  for (const x of events.sort((a, b) => a.date.localeCompare(b.date))) {
    const li = make("li"),
      bar = make("div");
    bar.className = "tools";
    bar.append(
      button("Modifier", () => {
        const date = make("input", "", {
            type: "date",
            value: x.date,
            required: true,
          }),
          title = make("input", "", {
            value: x.title,
            required: true,
            maxLength: 100,
          });
        ask(
          "Modifier la date",
          [field("Date", date), field("Événement", title)],
          async (key) => {
            const row = await api(
              "dates",
              { ...x, action: "edit", date: date.value, title: title.value },
              key,
            );
            events = events.map((e) => (e.id === row.id ? row : e));
            eventList();
          },
          "Enregistrer",
        );
      }),
      button("Supprimer", () =>
        ask(
          "Supprimer cette date ?",
          [make("p", x.title + " · " + day(x.date))],
          async (key) => {
            await api(
              "dates",
              { action: "delete", id: x.id, version: x.version },
              key,
            );
            events = events.filter((e) => e.id !== x.id);
            eventList();
          },
          "Supprimer",
        ),
      ),
    );
    li.append(
      make(
        "time",
        day(x.date) + (x.date < today ? " · passée" : " · à venir"),
        { dateTime: x.date },
      ),
      make("strong", x.title),
      bar,
    );
    el("events").append(li);
  }
}
el("agenda").onclick = async () => {
  el("dates").showModal();
  el("dates-status").textContent = "Chargement…";
  try {
    events = await api("dates");
    eventList();
    el("dates-status").textContent = events.length ? "" : "Aucune date.";
  } catch (e) {
    el("dates-status").textContent = e.message;
  }
};
el("close-dates").onclick = () => el("dates").close();
el("dates").onclose = () => (el("event-key").value = "");
el("new-event").onsubmit = async (e) => {
  e.preventDefault();
  const btn = e.submitter;
  btn.disabled = true;
  const key = el("event-key").value;
  el("event-key").value = "";
  el("event-status").textContent = "Enregistrement…";
  try {
    events.push(
      await api(
        "dates",
        { date: el("day").value, title: el("event-title").value },
        key,
      ),
    );
    eventList();
    el("new-event").reset();
    el("event-status").textContent = "Date enregistrée.";
  } catch (err) {
    el("event-status").textContent = err.message;
  } finally {
    btn.disabled = false;
  }
};
new ResizeObserver(() => paint(el("wave"), true)).observe(el("wave"));
el("info").textContent = "Chargement des documents…";
try {
  await refresh();
  el("info").textContent = "";
  const id = new URL(location).searchParams.get("document");
  if (id) {
    const row = docs.find((x) => x.id === id);
    if (row) preview(row);
    else el("info").textContent = "Ce document est indisponible.";
  }
} catch (err) {
  render();
  el("info").replaceChildren(
    make("span", err.message + " "),
    button("Réessayer", () => location.reload()),
  );
}
