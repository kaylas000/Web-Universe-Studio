#!/usr/bin/env node
/* ЦЕХ · Метаплатформа — scripts/render_genome_gallery.mjs
   Сборка НОВЫХ дизайнов студии из Design Variance Engine (§12, VARIANCE_PLAYBOOK):
     seed проекта → ДНК (OKLCH-палитра × сетка × кнопки × иконки × иллюстрации × движение)
     → живой HTML-образец + PNG-карточка + витрина genome/gallery.html.

   Запуск:
     node scripts/render_genome_gallery.mjs                     # каталог dna-01…dna-08
     node scripts/render_genome_gallery.mjs --project=acme      # 5 вариантов брифа acme
     node scripts/render_genome_gallery.mjs --count=12          # свой размер каталога
     node scripts/render_genome_gallery.mjs --check             # проверка полноты витрины

   Выход: 0 — у каждого ДНК-дизайна есть HTML, JSON генома и PNG; 1 — есть пробелы.
*/

import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { writeGenomeSpecimens, writeGenomeGallery } from "./shots/genome-specimens.mjs";
import { renderGenomeCard } from "./shots/genome-card.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = join(ROOT, "verticals", "web_studio", "genome");

function parseArgs(argv) {
  const opts = { _: [] };
  for (const raw of argv) {
    if (!raw.startsWith("--")) { opts._.push(raw); continue; }
    const [key, value] = raw.replace(/^--/, "").split("=");
    opts[key.replace(/-([a-z])/g, (_m, c) => c.toUpperCase())] = value === undefined ? true : value;
  }
  return opts;
}

function build({ project, count }) {
  const res = writeGenomeSpecimens(project ? { projectId: String(project), count: 5 } : { count: Number(count ?? 8) });
  for (const item of res.written) {
    const pngPath = join(res.outDir, `${item.id}.genome.png`);
    writeFileSync(pngPath, renderGenomeCard({ id: item.id, dna: item.dna }, { width: 1600, height: 1000 }));
  }
  const gallery = writeGenomeGallery();
  process.stdout.write(
    `[genome] дизайнов ${res.written.length} · образцы+PNG+JSON в ${OUT.replace(ROOT + "/", "")}/\n` +
    `[genome] витрина: genome/gallery.html (${gallery.count}) · GALLERY.md обновлён\n`,
  );
  return res.written.map((w) => w.id);
}

async function check() {
  if (!existsSync(OUT)) {
    process.stdout.write("[genome] каталог пуст: verticals/web_studio/genome/ не найден\n");
    return 1;
  }
  const ids = readdirSync(OUT).filter((f) => f.endsWith(".genome.json")).map((f) => f.replace(/\.genome\.json$/, ""));
  const missing = [];
  for (const id of ids) {
    for (const ext of [".genome.specimen.html", ".genome.png"]) {
      const p = join(OUT, `${id}${ext}`);
      if (!existsSync(p)) missing.push(`${id}${ext}`);
      else if (ext === ".genome.png" && statSync(p).size < 2048) missing.push(`${id}${ext} (too small)`);
    }
  }
  if (missing.length === 0) {
    process.stdout.write(`[genome] витрина полна: ${ids.length} ДНК-дизайнов (HTML + PNG + JSON)\n`);
    return 0;
  }
  process.stdout.write(`[genome] пробелы (${missing.length}):\n` + missing.slice(0, 30).map((m) => `  ${m}`).join("\n") + "\n");
  return 1;
}

const opts = parseArgs(process.argv.slice(2));
if (opts.check === true) process.exit(await check());
if (opts.project || opts.count || opts._.length) {
  await build({ project: opts.project ?? opts._[0], count: opts.count });
} else {
  await build({ project: null, count: 8 });
}
process.exit(await check());
