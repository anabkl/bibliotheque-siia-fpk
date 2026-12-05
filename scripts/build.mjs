import { mkdir, copyFile } from "node:fs/promises";
import { build } from "esbuild";
await mkdir("public/vendor", { recursive: true });
for (const file of ["pdf.min.mjs", "pdf.worker.min.mjs"])
  await copyFile(
    "node_modules/pdfjs-dist/build/" + file,
    "public/vendor/" + file,
  );
await build({
  entryPoints: ["src/blob-client.js"],
  outfile: "public/blob-client.js",
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
});
await build({
  entryPoints: ["src/archive.js"],
  outfile: "public/vendor/archive.js",
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
});
