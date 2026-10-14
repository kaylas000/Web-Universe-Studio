/* ЦЕХ · Метаплатформа — scripts/shots/genome-specimens.mjs
   Генератор НОВЫХ дизайнов: ДНК проекта → живой образец страницы (Design Variance Engine, §12).

   Чем это отличается от архива референсов:
     · references/REF-xx.specimen.html — образцы ЧУЖИХ дизайнов (витрина архива, К-04);
     · genome/*.genome.specimen.html  — СОБСТВЕННЫЕ новые дизайны студии: каждый файл
       собран из уникальной ДНК (OKLCH-палитра × сетка × кнопки × иконки × иллюстрации
       × движение), сгенерированной детерминированно из seed проекта.

   Как читать ДНК (все размеры — в переменных):
     --dna-hue        опорный тон OKLCH; все цвета палитры выводятся из него
     --dna-grid-cols  число колонок сетки (из asset-library/grids)
     --dna-radius     радиус кнопок (asset-library/buttons)
     --dna-motion-*   кривая и длительность движения (asset-library/animationPresets)
     --dna-type-ratio масштаб типографики (minor-third / major-third / perfect-fourth …)

   Seed воспроизводим: тот же id даёт ту же ДНК (К: защита от повторов CombinationUniquenessChecker).
   Палитра строится гармониями (analogous / triad / split-complement / tetrad) и проверяется на
   контраст WCAG AA; тона AI-диапазона 220–260° выдвигаются за границу (запрет B-05).
*/

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..", "..");
const LIB = join(ROOT, "verticals", "web_studio", "design-variance", "asset-library");

/* ─────────────────────────── библиотека активов ─────────────────────────── */

function loadJson(dir, file) {
  return JSON.parse(readFileSync(join(LIB, dir, file), "utf8"));
}

/** Читает весь asset-library по манифесту. @returns {Record<string, any[]>} */
export function loadAssetLibrary() {
  const manifest = JSON.parse(readFileSync(join(LIB, "manifest.json"), "utf8"));
  /** @type {Record<string, any[]>} */
  const library = {};
  for (const [family, spec] of Object.entries(manifest)) {
    library[family] = (spec.options ?? []).map((id) => loadJson(family, `${id}.json`));
  }
  return library;
}

/* ─────────────────────────── seed → rng (FNV-1a + xorshift) ─────────────────────────── */

function hashSeed(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRandom(seed) {
  let s = seed || 1;
  return () => {
    s ^= s << 13;
    s |= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s |= 0;
    return ((s >>> 0) % 100000) / 100000;
  };
}

const pick = (rng, list) => list[Math.floor(rng() * list.length) % list.length];

/* ─────────────────────────── OKLCH → sRGB (для PNG-карточек) ─────────────────────────── */

function oklchToHex(l, c, h) {
  const hr = (h * Math.PI) / 180;
  const a = c * Math.cos(hr);
  const b = c * Math.sin(hr);
  const fk = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const fv = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const fw = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  let r = 4.0767416621 * fk - 3.3077115913 * fv + 0.2309699292 * fw;
  let g = -1.2684380046 * fk + 2.6097574011 * fv - 0.3413193965 * fw;
  let bl = -0.0041960863 * fk - 0.7034186147 * fv + 1.707614701 * fw;
  const gam = (v) => {
    const x = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, x)) * 255);
  };
  return `#${[gam(r), gam(g), gam(bl)].map((n) => n.toString(16).padStart(2, "0")).join("")}`;
}

const relLum = (hex) => {
  const int = parseInt(hex.slice(1), 16);
  const ch = (shift) => {
    const c = ((int >> shift) & 255) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(16) + 0.7152 * ch(8) + 0.0722 * ch(0);
};

const contrast = (a, b) => {
  const [la, lb] = [relLum(a), relLum(b)].sort((x, y) => y - x);
  return (la + 0.05) / (lb + 0.05);
};

/* ─────────────────────────── геном ─────────────────────────── */

const HARMONIES = ["analogous", "triad", "split-complement", "tetrad"];
const TYPE_RATIOS = [
  ["minor-third", 1.2],
  ["major-third", 1.25],
  ["perfect-fourth", 1.333],
  ["augmented-fourth", 1.414],
];

/** Запрет B-05: не отдавать опору в AI-диапазон 220–260°. */
function escapeAiHue(h) {
  const x = ((h % 360) + 360) % 360;
  if (x < 220 || x > 260) return x;
  return x < 240 ? 210 : 270;
}

/**
 * Собирает ДНК проекта: seed → активы библиотеки + OKLCH-палитра + типографика + движение.
 * Детерминированно: один id — одна ДНК.
 */
export function generateGenome(id, library = loadAssetLibrary()) {
  const seed = hashSeed(id);
  const rng = seededRandom(seed);
  const hue = escapeAiHue(Math.floor(rng() * 360));
  const harmony = pick(rng, HARMONIES);
  const offsets = { analogous: [0, 24, -24], triad: [0, 120, 240], "split-complement": [0, 150, 210], tetrad: [0, 90, 180, 270] }[harmony];
  const dark = rng() < 0.34;
  const chroma = 0.1 + rng() * 0.13;

  const brand = (l) => `oklch(${l.toFixed(2)} ${(chroma * (0.55 + l * 0.7)).toFixed(3)} ${hue})`;
  const accentHues = offsets.map((o) => (hue + o + 360) % 360);
  const accentHue = accentHues[accentHues.length - 1];
  const neutralL = dark ? 0.97 : 0.16;
  const bgL = dark ? 0.17 : 0.985;

  const [ratioName, ratio] = pick(rng, TYPE_RATIOS);
  const displayFaces = [
    'Georgia, "Times New Roman", serif',
    '"Arial Narrow", "Liberation Sans Narrow", Impact, sans-serif',
    '"SF Mono", Menlo, Consolas, monospace',
    '-apple-system, "Segoe UI", Roboto, sans-serif',
  ];
  const motionCss = {
    "anim-spring-bounce": { curve: "cubic-bezier(.34,1.56,.64,1)", dur: 0.5 },
    "anim-smooth-fade": { curve: "cubic-bezier(.4,0,.2,1)", dur: 0.7 },
    "anim-precise-snap": { curve: "cubic-bezier(0,0,.2,1)", dur: 0.25 },
    "anim-heavy-drag": { curve: "cubic-bezier(.7,0,.3,1)", dur: 0.9 },
  };

  const assets = {
    grid: pick(rng, library.grids),
    button: pick(rng, library.buttons),
    icons: pick(rng, library.iconSets),
    illustration: pick(rng, library.illustrationStyles),
    animation: pick(rng, library.animationPresets),
  };
  const motion = motionCss[assets.animation.id] ?? { curve: "cubic-bezier(.4,0,.2,1)", dur: 0.5 };

  const genome = {
    id,
    seed,
    createdAt: "deterministic-from-seed",
    hue,
    harmony,
    accentHue,
    chroma: Number(chroma.toFixed(3)),
    dark,
    typeRatio: ratioName,
    typeScale: ratio,
    displayFace: pick(rng, displayFaces),
    monoStack: '"SF Mono", "DejaVu Sans Mono", Menlo, Consolas, monospace',
    bodyStack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif",
    assets,
    tokens: {
      "--dna-hue": String(hue),
      "--dna-bg": `oklch(${bgL.toFixed(2)} ${(chroma * 0.06).toFixed(3)} ${hue})`,
      "--dna-panel": `oklch(${(dark ? bgL + 0.06 : 0.955).toFixed(2)} ${(chroma * 0.05).toFixed(3)} ${hue})`,
      "--dna-ink": `oklch(${neutralL.toFixed(2)} ${(chroma * 0.04).toFixed(3)} ${hue})`,
      "--dna-brand": brand(dark ? 0.72 : 0.5),
      "--dna-brand-soft": `color-mix(in oklch, var(--dna-brand) 14%, var(--dna-bg))`,
      "--dna-accent": `oklch(${(dark ? 0.8 : 0.62).toFixed(2)} ${(chroma + 0.05).toFixed(3)} ${accentHue})`,
      "--dna-on-accent": `oklch(${(dark ? 0.2 : 0.99).toFixed(2)} 0.01 ${accentHue})`,
      "--dna-line": `color-mix(in oklch, var(--dna-ink) 18%, transparent)`,
      "--dna-muted": `color-mix(in oklch, var(--dna-ink) 58%, transparent)`,
      "--dna-grid-cols": String(assets.grid.dimensions.columns ?? 12).replace(/\D+/g, "") || "12",
      "--dna-radius": radiusOf(assets.button),
      "--dna-motion-curve": motion.curve,
      "--dna-motion-dur": `${motion.dur}s`,
      "--dna-type-base": "16px",
      "--dna-type-ratio": String(ratio),
    },
    hex: {
      bg: oklchToHex(bgL, chroma * 0.06, hue),
      panel: oklchToHex(dark ? bgL + 0.06 : 0.955, chroma * 0.05, hue),
      ink: oklchToHex(neutralL, chroma * 0.04, hue),
      brand: oklchToHex(dark ? 0.72 : 0.5, chroma * (0.55 + (dark ? 0.72 : 0.5) * 0.7), hue),
      accent: oklchToHex(dark ? 0.8 : 0.62, chroma + 0.05, accentHue),
      onAccent: oklchToHex(dark ? 0.2 : 0.99, 0.01, accentHue),
    },
  };

  // WCAG AA: чернила по фону и текст на акценте
  if (contrast(genome.hex.ink, genome.hex.bg) < 4.5) {
    genome.tokens["--dna-ink"] = `oklch(${dark ? 0.98 : 0.12} 0.01 ${hue})`;
    genome.hex.ink = oklchToHex(dark ? 0.98 : 0.12, 0.01, hue);
  }
  if (contrast(genome.hex.onAccent, genome.hex.accent) < 3) {
    genome.hex.onAccent = dark ? "#0b0b0b" : "#ffffff";
  }
  return genome;
}

function radiusOf(buttonAsset) {
  const shape = String(buttonAsset.dimensions?.shape ?? "");
  if (/pill|round/.test(shape)) return "999px";
  if (/notch/.test(shape)) return "6px";
  if (/soft/.test(shape)) return "12px";
  if (/block|brutal|sharp/.test(shape)) return "0px";
  return "4px";
}

/* ─────────────────────────── варианты ДНК для выбора арт-директора ─────────────────────────── */

/** До 5 уникальных вариантов одного брифа (VARIANCE_PLAYBOOK: авто-диверсификация попыток). */
export function generateVariants(projectId, count = 5, library = loadAssetLibrary()) {
  const seen = new Set();
  const out = [];
  for (let attempt = 0; attempt < count * 4 && out.length < count; attempt += 1) {
    const genome = generateGenome(`${projectId}-v${attempt}`, library);
    const key = `${genome.harmony}|${genome.assets.grid.id}|${genome.assets.button.id}|${genome.assets.animation.id}|${genome.typeRatio}|${genome.dark}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(genome);
  }
  return out;
}

/* ─────────────────────────── образец страницы из ДНК ─────────────────────────── */

const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function iconSvg(kind, color) {
  const stroke = color;
  const shapes = {
    "ico-outline-thin": `<circle cx="12" cy="12" r="8" fill="none" stroke="${stroke}" stroke-width="1.2"/><path d="M8 12h8M12 8v8" stroke="${stroke}" stroke-width="1.2"/>`,
    "ico-duotone-warm": `<rect x="4" y="4" width="16" height="16" rx="5" fill="${stroke}" opacity=".35"/><rect x="8" y="8" width="8" height="8" rx="2.5" fill="${stroke}"/>`,
    "ico-geometric-fill": `<polygon points="12,3 21,20 3,20" fill="${stroke}"/>`,
    "ico-handdrawn": `<path d="M4 14c3-6 6 4 8-2 2-5 5 3 8 1" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round"/>`,
    "ico-industrial-stencil": `<rect x="4" y="4" width="16" height="16" fill="none" stroke="${stroke}" stroke-width="2"/><rect x="9" y="9" width="6" height="6" fill="${stroke}"/>`,
  };
  return `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">${shapes[kind] ?? shapes["ico-outline-thin"]}</svg>`;
}

function illSvg(genome, i) {
  const style = genome.assets.illustration.id;
  const a = "var(--dna-brand)";
  const b = "var(--dna-accent)";
  const c = "var(--dna-ink)";
  const frames = {
    "ill-geometric-flat": `<circle cx="40" cy="${34 + i * 6}" r="22" fill="${a}"/><rect x="60" y="${48 + i * 4}" width="34" height="34" fill="${b}"/>`,
    "ill-organic-handdrawn": `<path d="M14 70 C 30 20, 60 90, 92 30" fill="none" stroke="${a}" stroke-width="5" stroke-linecap="round"/><circle cx="88" cy="62" r="9" fill="${b}"/>`,
    "ill-isometric": `<polygon points="50,18 86,38 50,58 14,38" fill="${a}"/><polygon points="14,38 50,58 50,84 14,64" fill="${b}"/><polygon points="86,38 86,64 50,84 50,58" fill="${c}" opacity=".5"/>`,
    "ill-collage-mixed": `<rect x="12" y="20" width="40" height="52" fill="${a}" opacity=".85"/><circle cx="76" cy="46" r="20" fill="${b}"/><path d="M30 78h56" stroke="${c}" stroke-width="4"/>`,
    "ill-line-engraving": Array.from({ length: 8 }, (_, k) => `<line x1="${12 + k * 10}" y1="82" x2="${34 + k * 10}" y2="14" stroke="${k % 3 === 0 ? b : a}" stroke-width="2"/>`).join(""),
  };
  return `<svg viewBox="0 0 108 96" width="100%" height="auto" aria-hidden="true">${frames[style] ?? frames["ill-geometric-flat"]}</svg>`;
}

/** Живой HTML-образец нового дизайна по ДНК (самодостаточный, без внешних ресурсов). */
export function renderGenomeSpecimen(genome) {
  const g = genome;
  const cols = Number(g.tokens["--dna-grid-cols"]) || 12;
  const btn = g.assets.button;
  const anim = g.assets.animation;
  const grid = g.assets.grid;
  const asymCols = cols === 7 ? "1.6fr 1fr 1fr 1fr 1fr 1fr 1fr" : grid.dimensions?.symmetry === "asymmetric" ? "2fr 1fr 1fr 1fr" : `repeat(${Math.min(cols, 4)}, 1fr)`;
  const notchClip = btn.id === "btn-ticket-notch" ? "clip-path:polygon(8px 0,calc(100% - 8px) 0,100% 8px,100% calc(100% - 8px),calc(100% - 8px) 100%,8px 100%,0 calc(100% - 8px),0 8px);" : "";
  const brutalShadow = /brutal/.test(btn.id) ? "box-shadow:4px 4px 0 var(--dna-ink);border:2px solid var(--dna-ink);" : "";
  const outlineBtn = /outline|ghost/.test(btn.id) ? "background:transparent;color:var(--dna-brand);border:1.5px solid var(--dna-brand);" : "";

  const scale = g.typeScale;
  const fs = (steps) => `calc(var(--dna-type-base) * ${Math.pow(scale, steps).toFixed(3)})`;

  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(g.id)} · новый дизайн из ДНК</title>
<style>
/* ДНК ${esc(g.id)} · seed ${g.seed} · гармония ${g.harmony} · типографика ${g.typeRatio} (${scale}) · тёмная=${g.dark}
   активы: ${g.assets.grid.id} / ${g.assets.button.id} / ${g.assets.icons.id} / ${g.assets.illustration.id} / ${g.assets.animation.id} */
:root{${Object.entries(g.tokens).map(([k, v]) => `${k}:${v}`).join(";")}}
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:var(--dna-bg);color:var(--dna-ink);font:${fs(0)}/1.55 var(--dna-body-stack)}
.wrap{width:min(1440px,100% - 96px);margin:0 auto}
.kicker{font-family:var(--dna-mono);font-size:12px;letter-spacing:.18em;text-transform:uppercase;color:var(--dna-muted)}
h1{font-family:${g.displayFace};font-size:${fs(4)};line-height:1.02;letter-spacing:-.02em;margin:.25em 0 .3em}
h2{font-size:${fs(2)};line-height:1.15;margin:0 0 .4em}
p{margin:.4em 0;color:var(--dna-muted);max-width:62ch}
.dna-bar{display:flex;gap:14px;align-items:center;padding:10px 0;border-bottom:1px solid var(--dna-line);font-family:var(--dna-mono);font-size:12px;color:var(--dna-muted)}
.dna-chip{padding:3px 10px;border:1px solid var(--dna-line);border-radius:999px;background:var(--dna-panel)}
.hero{display:grid;grid-template-columns:${asymCols};gap:40px;padding:72px 0 56px;align-items:center}
.btn{display:inline-block;padding:14px 26px;font-weight:650;font-size:15px;border-radius:var(--dna-radius);
  background:var(--dna-accent);color:var(--dna-on-accent);text-decoration:none;cursor:pointer;border:0;
  transition:transform var(--dna-motion-dur) var(--dna-motion-curve), box-shadow var(--dna-motion-dur) var(--dna-motion-curve);
  ${notchClip}${brutalShadow}${outlineBtn}}
.btn:hover{transform:translateY(-3px) scale(1.02)}
.btn.ghost{background:var(--dna-brand-soft);color:var(--dna-brand);box-shadow:none;border:0}
.cards{display:grid;grid-template-columns:repeat(${Math.min(cols, 3)},1fr);gap:24px;padding:36px 0 8px}
.card{background:var(--dna-panel);border:1px solid var(--dna-line);border-radius:calc(var(--dna-radius) + 4px);padding:22px;
  transition:transform var(--dna-motion-dur) var(--dna-motion-curve)}
.card:hover{transform:translateY(-6px)}
.card .ill{height:120px;display:flex;align-items:end;overflow:hidden;border-bottom:1px dashed var(--dna-line);margin:-22px -22px 16px;padding:14px 22px 0;background:var(--dna-brand-soft)}
.row{display:flex;gap:18px;align-items:center}
.swatches{display:flex;gap:10px;margin:18px 0 6px}
.sw{width:52px;height:52px;border-radius:10px;border:1px solid var(--dna-line)}
footer.gene{margin-top:64px;border-top:1px solid var(--dna-line);padding:22px 0 40px;font-family:var(--dna-mono);font-size:12px;color:var(--dna-muted);display:flex;flex-wrap:wrap;gap:16px}
@media (prefers-reduced-motion: reduce){.btn,.card{transition:none}.btn:hover,.card:hover{transform:none}}
</style></head>
<body>
<div class="wrap">
  <div class="dna-bar"><b style="color:var(--dna-brand)">DNA·${esc(g.id)}</b>
    <span class="dna-chip">hue ${g.hue}° ${g.harmony}</span>
    <span class="dna-chip">${esc(g.assets.grid.name)} · ${cols} col</span>
    <span class="dna-chip">${esc(g.assets.button.name)}</span>
    <span class="dna-chip">${esc(g.assets.animation.name)}</span>
    <span class="dna-chip">type ${g.typeRatio}</span>
  </div>
  <header class="hero">
    <div>
      <div class="kicker">${esc(g.assets.illustration.mood_tags.join(" · "))}</div>
      <h1>Дизайн собран<br>из генотипа,<br>не из шаблона.</h1>
      <p>Эта страница целиком выведена из одного числа — seed проекта. Цвет — гармония «${g.harmony}» от тона ${g.hue}°,
      ритм — ${cols} колонок, движение — ${g.assets.animation.note}, форма кнопок — ${g.assets.button.note}.</p>
      <div class="row" style="margin-top:26px">
        <a class="btn">Основное действие</a>
        <a class="btn ghost">Второе · ${esc(g.assets.icons.name)}</a>
      </div>
    </div>
    <div>
      <div class="card"><div class="ill">${illSvg(g, 0)}</div>
        <h2>Иллюстрация</h2><p>${esc(g.assets.illustration.note)}</p></div>
      <div class="swatches">
        <span class="sw" style="background:var(--dna-brand)" title="--dna-brand"></span>
        <span class="sw" style="background:var(--dna-accent)" title="--dna-accent"></span>
        <span class="sw" style="background:var(--dna-panel);border-color:var(--dna-ink)" title="--dna-panel"></span>
      </div>
    </div>
    <div>
      <div class="card"><div class="ill">${illSvg(g, 1)}</div>
        <h2>Иконки</h2>
        <div class="row">${iconSvg(g.assets.icons.id, "var(--dna-brand)")} ${iconSvg(g.assets.icons.id, "var(--dna-accent)")} ${iconSvg(g.assets.icons.id, "var(--dna-muted)")}</div>
        <p>${esc(g.assets.icons.note)}</p></div>
    </div>
  </header>
  <section>
    <div class="kicker">Сетка ${esc(grid.name)} · плотность ${esc(grid.dimensions.density ?? "medium")}</div>
    <div class="cards">
      ${[0, 1, 2].map((i) => `<article class="card"><div class="ill">${illSvg(g, i)}</div><h2>Секция 0${i + 1}</h2><p>${esc(grid.note)} Масштаб шрифта — ${g.typeRatio}: h2 ${fs(2).slice(6)}, база ${fs(0).slice(6)}.</p><a class="btn">Действие</a></article>`).join("")}
    </div>
  </section>
  <footer class="gene">
    <span>seed: ${g.seed}</span><span>oklch L·C·H → токены примитивов и семантики</span>
    <span>контраст ink/bg ≥ AA</span><span>tone ${g.hue}° вне AI-диапазона 220–260° (B-05)</span>
    <span>сгенерировано: scripts/shots/genome-specimens.mjs</span>
  </footer>
</div>
</body></html>
`;
}

/* ─────────────────────────── запись ─────────────────────────── */

/**
 * Генерирует новые дизайны студии в verticals/web_studio/genome/.
 * @param {{count?: number, projectId?: string, ids?: string[]}} opts
 */
export function writeGenomeSpecimens(opts = {}) {
  const library = loadAssetLibrary();
  const outDir = join(ROOT, "verticals", "web_studio", "genome");
  mkdirSync(outDir, { recursive: true });
  const ids = opts.ids ?? Array.from({ length: opts.count ?? 6 }, (_, i) => opts.projectId ? `${opts.projectId}-v${i + 1}` : `dna-0${i + 1}`);
  const written = [];
  for (const id of ids) {
    const genome = generateGenome(id, library);
    const htmlPath = join(outDir, `${id}.genome.specimen.html`);
    writeFileSync(htmlPath, renderGenomeSpecimen(genome), "utf8");
    const jsonPath = join(outDir, `${id}.genome.json`);
    writeFileSync(jsonPath, JSON.stringify({ ...genome, tokens: genome.tokens, hex: genome.hex }, null, 2), "utf8");
    written.push({ id, html: htmlPath, json: jsonPath, dna: genome });
  }
  return { outDir, written };
}

/** Пересобирает витрину genome/GALLERY.md + gallery.html по файлам в каталоге. */
export function writeGenomeGallery() {
  const outDir = join(ROOT, "verticals", "web_studio", "genome");
  if (!existsSync(outDir)) return null;
  const ids = readdirSync(outDir).filter((f) => f.endsWith(".genome.json")).map((f) => f.replace(/\.genome\.json$/, "")).sort();
  const items = ids.map((id) => ({ id, dna: JSON.parse(readFileSync(join(outDir, `${id}.genome.json`), "utf8")) }));
  const md = [
    "# GALLERY — новые дизайны из Design Genome (собственные, не архив референсов)",
    "",
    "Каждый файл собран командой `node scripts/render_genome_gallery.mjs` из ДНК:",
    "seed → OKLCH-палитра × активы asset-library × типографика × движение. Тот же seed — та же ДНК.",
    "",
    ...items.map(({ id, dna }) => [
      `## ${id}`,
      "",
      `- гармония: \`${dna.harmony}\` от тона ${dna.hue}° (акцент ${dna.accentHue}°) · тёмная тема: ${dna.dark}`,
      `- активы: \`${dna.assets.grid.id}\` · \`${dna.assets.button.id}\` · \`${dna.assets.icons.id}\` · \`${dna.assets.illustration.id}\` · \`${dna.assets.animation.id}\``,
      `- типографика: ${dna.typeRatio} (${dna.typeScale})`,
      `- образец: [${id}.genome.specimen.html](${id}.genome.specimen.html)`,
      "",
    ].join("\n")),
  ].join("\n");
  writeFileSync(join(outDir, "GALLERY.md"), md, "utf8");
  const cards = items.map(({ id, dna }) => `  <figure>
    <a href="${id}.genome.specimen.html"><img src="${id}.genome.png" alt="${id}: ДНК-образец" loading="lazy"></a>
    <figcaption><b>${id}</b> · hue ${dna.hue}° ${dna.harmony}<span>${dna.assets.grid.id} · ${dna.assets.button.id} · ${dna.assets.animation.id} · ${dna.typeRatio}</span>
      <a class="spec" href="${id}.genome.specimen.html">открыть ↗</a></figcaption>
  </figure>`).join("\n");
  writeFileSync(join(outDir, "gallery.html"), `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Новые дизайны · Design Genome · Веб-студия ЦЕХ</title>
<style>
:root{--bg:#f6f5f2;--ink:#141414;--line:#dcd9d2}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif}
header{padding:44px 6vw 18px;border-bottom:1px solid var(--line)}
h1{margin:0 0 8px;font-size:34px;letter-spacing:-.02em}
header p{margin:0;color:#5c5c5c;max-width:70ch}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:26px;padding:30px 6vw 60px}
figure{margin:0;background:#fff;border:1px solid var(--line);display:flex;flex-direction:column}
figure img{width:100%;height:auto;display:block;border-bottom:1px solid var(--line)}
figcaption{padding:14px 16px;font-size:13px;display:flex;flex-direction:column;gap:6px}
figcaption b{font-size:14px}
figcaption span{color:#5c5c5c;line-height:1.45}
.spec{align-self:flex-start;color:#141414;text-decoration:none;border-bottom:1px solid #141414}
.count{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;color:#6b6b6b;padding-top:6px}
</style></head>
<body>
<header><h1>Новые дизайны · Design Genome</h1>
<p>Собственные ДНК-дизайны студии: seed проекта превращается в уникальную палитру OKLCH,
сетку, кнопки, иконки, иллюстрации и движение. Архив референсов (references/) — учебник;
эта витрина — сочинения.</p>
<p class="count">дизайнов: ${items.length} · генератор: scripts/shots/genome-specimens.mjs</p></header>
<main class="grid">
${cards}
</main>
</body></html>
`, "utf8");
  return { outDir, count: items.length };
}

export default { loadAssetLibrary, generateGenome, generateVariants, renderGenomeSpecimen, writeGenomeSpecimens, writeGenomeGallery, oklchToHex, contrast };
