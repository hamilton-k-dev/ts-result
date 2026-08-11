/**
 * Mesure ce que coûte réellement la bibliothèque, minifiée et gzippée.
 *
 * On mesure plusieurs sous-ensembles d'imports plutôt qu'un seul total: la
 * représentation en données nues rend chaque combinateur tree-shakable, donc le
 * chiffre honnête est « ce que vous payez pour ce que vous utilisez ».
 */
import { build } from "esbuild";
import { gzipSync, brotliCompressSync } from "node:zlib";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SCENARIOS = [
  { name: "ok, err, match", imports: ["ok", "err", "match"] },
  { name: "+ map, andThen, pipe", imports: ["ok", "err", "match", "map", "andThen", "pipe", "unwrapOr"] },
  { name: "+ interop (tryCatch, fromPromise)", imports: ["ok", "err", "match", "map", "andThen", "pipe", "unwrapOr", "tryCatch", "fromPromise"] },
  { name: "everything", imports: null },
];

const dir = mkdtempSync(join(tmpdir(), "ts-result-size-"));
const entry = new URL("../dist/index.js", import.meta.url).pathname;
const rows = [];

for (const scenario of SCENARIOS) {
  const file = join(dir, "entry.js");
  const source = scenario.imports
    ? `import { ${scenario.imports.join(", ")} } from ${JSON.stringify(entry)};\n` +
      `globalThis.__keep = [${scenario.imports.join(", ")}];\n`
    : `import * as lib from ${JSON.stringify(entry)};\nglobalThis.__keep = lib;\n`;
  writeFileSync(file, source);

  const out = await build({
    entryPoints: [file],
    bundle: true,
    minify: true,
    format: "esm",
    write: false,
    logLevel: "silent",
  });
  const code = out.outputFiles[0].contents;
  rows.push({
    name: scenario.name,
    min: code.byteLength,
    gzip: gzipSync(code).byteLength,
    brotli: brotliCompressSync(code).byteLength,
  });
}

rmSync(dir, { recursive: true, force: true });

const pad = (s, n) => String(s).padEnd(n);
console.log(`\n  ${pad("IMPORTS", 38)}${pad("MIN", 9)}${pad("GZIP", 9)}BROTLI`);
console.log(`  ${"─".repeat(62)}`);
for (const r of rows) {
  console.log(`  ${pad(r.name, 38)}${pad(`${r.min} B`, 9)}${pad(`${r.gzip} B`, 9)}${r.brotli} B`);
}
const full = rows.at(-1);
console.log(`\n  Full surface: ${full.gzip} B gzipped — budget is 1024 B.`);
console.log(full.gzip <= 1024 ? "  Within budget.\n" : "  OVER BUDGET.\n");
process.exit(full.gzip <= 1024 ? 0 : 1);
