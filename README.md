<p align="center"><img src="docs/assets/folio-banner.svg" alt="Folio — Academic resources, thoughtfully organized." width="100%"></p>
<h1 align="center">Folio</h1>
<p align="center"><strong>An academic resource library for Master SIIA students in Khouribga.</strong></p>
<p align="center"><a href="https://bibliotheque-siia-fpk.vercel.app/">Live demo</a> · <a href="#features">Features</a> · <a href="#architecture">Architecture</a> · <a href="#getting-started">Getting started</a> · <a href="#developer">Developer</a></p>

A lecturer sends a revised handout in a group chat. A student still has the old copy on their phone. Folio gives the class one module catalogue, a stable link to each document, and a shared list of upcoming deadlines. A maintainer can replace the underlying PDF while preserving the link students have already shared.

## Features

| For students | For maintainers |
| --- | --- |
| Search by title, filename or module; combine terms and ignore accents | Upload a batch with editable titles, file progress and a retry queue |
| Sort by date, name or size; see module totals | Rename, move or replace a document while keeping its ID |
| Preview a page, zoom, fit to width, open the original or download directly | Move one document or a selection to the recycle bin |
| Export a module or a selection as a ZIP; share a document link | Restore within 30 days or explicitly purge stored copies |
| Read academic dates without signing in | Add, edit and remove dates using the administrative key |

## Screenshots

These captures show the running interface in Chromium with sample documents. The preview contains an original test PDF.

![Desktop library](docs/screenshots/desktop-homepage.webp)

| Mobile catalogue | Document actions | Integrated PDF reader |
| --- | --- | --- |
| ![Mobile documents](docs/screenshots/mobile-documents.webp) | ![Actions for an individual document](docs/screenshots/document-management.webp) | ![PDF page controls on a phone-sized viewport](docs/screenshots/mobile-pdf-viewer.webp) |

[Upload queue](docs/screenshots/upload-interface.webp) · [Important dates](docs/screenshots/important-dates.webp) · [Recycle bin](docs/screenshots/recycle-bin.webp) · [All captures](docs/screenshots/)

## Architecture

```mermaid
flowchart TD
  Student["Student browser"] -->|Catalogue and dates| Read["Public GET endpoints"]
  Student -->|Preview or download| Files["Public PDF objects"]
  Student -->|Selected PDFs| Zip["Browser ZIP builder"]
  Files --> Zip
  Editor["Maintainer browser"] -->|Key per operation| Write["Protected POST endpoints"]
  Write -->|Scoped upload token| Editor
  Editor -->|Direct upload| Files
  Write -->|Conditional write| Index["Encrypted metadata in Blob"]
  Read --> Index
  Read --> Legacy["Legacy document and date listings"]
```

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Interface | HTML, CSS, JavaScript ES modules | Responsive catalogue, native dialogs, search and keyboard controls |
| Server | Node.js functions on Vercel | Check the key, validate uploads, resolve object identities and apply changes |
| Persistence | Vercel Blob | PDF bytes, existing path-based records and the encrypted V2 catalogue |
| Reader and archives | PDF.js and fflate | Render one requested page on a canvas; stream PDF chunks into a bounded ZIP |
| Build and tests | npm, esbuild, Node test runner | Bundle client libraries, copy the PDF worker and exercise API handlers |

### Document lifecycle

```mermaid
flowchart TD
  File["Select PDF"] --> Grant["Authorise one object path"]
  Grant --> Upload["Upload directly to Blob"]
  Upload --> Validate["Verify stored size, MIME, header and end marker"]
  Validate --> Publish["Commit catalogue entry"]
  Publish --> Active["Public document ID"]
  Active -->|Validated replacement| Publish
  Active -->|Remove from catalogue| Bin["Recycle bin"]
  Bin -->|Restore within 30 days| Active
  Bin -->|Confirmed purge| End["Remove stored versions"]
```

**Large uploads.** Each file has a 100 MiB limit. The server authorises one path for up to an hour. The browser sends files sequentially and uses multipart transfer above 8 MiB. Successful queue items are skipped on retry. Duplicate suggestions compare names within the module and indicate whether sizes also match; they are hints, not proof of identical bytes. An interrupted transfer may require retransmitting the current file.

**Concurrent edits.** Document versions reject stale mutations. Conditional writes use the catalogue ETag to prevent concurrent updates from silently replacing each other. A bulk delete validates the whole selection before writing. Renaming and moving update metadata. A replacement is validated before the catalogue points to it. Previous versions are tracked for purge.

**Reading on a phone.** Preview and ZIP libraries load on demand. Direct downloads use the storage URL and its download flag. ZIP export reads files in sequence, sanitises entry names, numbers duplicate names and checks the size and PDF header. The browser retains the final archive in memory. The 128 MiB input cap and smaller-selection fallback limit its working set.

## API and access

| Method and route | Operations | Access |
| --- | --- | --- |
| GET /api/supports | List active documents with size, dates, ID, version and download links | Public |
| GET /api/dates | List semester events in chronological order | Public |
| POST /api/upload-token | Authorise one PDF upload after checking module, filename, title and size | Administrative key |
| POST /api/supports | Publish, rename, move, replace, remove a selection, inspect the bin, restore or purge | Administrative key |
| POST /api/dates | Add, edit or remove an event | Administrative key |
| Direct PDF, shared link, preview and ZIP | Read public resources; archive assembly runs in the browser | Public |

The administrative key is checked server-side using equal-length digests and a timing-safe comparison. Forms clear the password field after submission. Failed key attempts are throttled per address **within each warm function instance**. There are no persistent administrative sessions.

**Storage boundaries.** The public catalogue excludes recycled records. Anyone holding a previously issued direct Blob URL can still read that object until it is purged and applicable caches expire. Restoration is available for 30 days; permanent cleanup is manual. An upload interrupted after storage succeeds but before publication can leave an unlisted object. Reported module sizes count active PDFs only. Header and end-marker checks do not constitute malware scanning.

## Getting started

Use Node.js 22 or later and npm. From a local clone:

```sh
git clone https://github.com/anabkl/bibliotheque-siia-fpk.git
cd bibliotheque-siia-fpk
npm ci
npm test
npm run build
```

To exercise the API locally, use a development Vercel project or development environment with a separate public Blob store. Set the two variables below in that environment, then run:

```sh
npx vercel link
npx vercel env pull .env.local
npx vercel dev
```

Open the local address printed by the CLI. Tests use an in-memory storage adapter and do not need production credentials. The project uses JavaScript; the available checks are the build and Node test suite.

| Variable | Required for | Purpose |
| --- | --- | --- |
| LIBRARY_ADMIN_KEY | Runtime | Authorise protected operations and derive the AES-GCM catalogue encryption key |
| BLOB_READ_WRITE_TOKEN | Runtime | Server-side access to the linked Blob store |

Keep a recoverable copy of the administrative key in the deployment secret manager. Changing it requires re-encrypting the catalogue with the new key. Environment files are ignored by Git. There are no database migrations. Legacy PDF objects and calendar entries are read alongside the V2 catalogue.

### Project structure

| Path | Contents |
| --- | --- |
| public/ | Catalogue, styles, PDF reader, upload queue and original Folio emblem |
| api/ | Three HTTP handlers for documents, upload authorisation and dates |
| lib/ | Key verification, storage access, encryption and catalogue versioning |
| src/, scripts/ | Client dependency entry points, ZIP implementation and build script |
| tests/ | Isolated API lifecycle, error cases and ZIP integrity checks |
| docs/assets/, docs/screenshots/ | Banner and real interface captures |

### Deployment

The existing Vercel project tracks the GitHub repository. Its production branch is **main**. Vercel runs `npm run build`, publishes `public/` and deploys `api/` as functions. A course upload changes stored data without requiring a Git commit. For a release, check the deployment SHA and production alias, then open a document and the calendar.

## Academic context

Folio serves semester 7 of the **Master Systèmes d’Information et Intelligence Artificielle**, Faculté Polydisciplinaire de Khouribga, Université Sultan Moulay Slimane, Morocco. The catalogue follows the timetable:

- Administration des bases de données
- Apprentissage automatique avancé
- Intelligence artificielle par réseaux profonds
- Initiatives citoyennes et durabilité universitaire
- Statistique et analyse de données
- Python for DataScience
- Anglais

**Roadmap.** Potential next steps include physical-device testing for mobile Safari, an administrator-reviewed cleanup process for unlisted uploads, and document-content indexing.

## Developer

**Anas Lahraoui** is a Master SIIA student interested in AI, machine learning, full-stack development, information systems, data engineering and cloud applications. [GitHub](https://github.com/anabkl) · [Portfolio](https://anas-portfolio-pro.vercel.app/)

Folio is an independent student project. Share academic documents with permission from their authors. Course materials retain their own rights and permissions. This repository does not specify a software license.

[Open Folio](https://bibliotheque-siia-fpk.vercel.app/) · [Source repository](https://github.com/anabkl/bibliotheque-siia-fpk)
