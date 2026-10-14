/* ЦЕХ · Метаплатформа — scripts/shots/genome-card.mjs
   PNG-карточка нового ДНК-дизайна без браузера (тот же нулевой движок, что и для архива).
   Кодит ДНК в пиксели: палитру (bg/panel/ink/brand/accent), сетку (число колонок и плотность),
   форму кнопки (радиус/насечки/брутал-тень) и ритм движения (длину шага штрихом).
*/

import { Canvas } from "./png.mjs";

const rgb = (hex) => {
  const int = parseInt(String(hex).replace("#", ""), 16);
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
};

/** @param {{id:string,dna:any}} item */
export function renderGenomeCard(item, opts = {}) {
  const width = Number(opts.width ?? 1600);
  const height = Number(opts.height ?? 1000);
  const dna = item.dna;
  const bg = rgb(dna.hex.bg);
  const canvas = new Canvas(width, height, dna.hex.bg);
  const pad = Math.round(width * 0.035);

  // шапка: id и ДНК-строка
  canvas.rect(0, 0, width, Math.round(height * 0.1), dna.hex.ink, 1);
  canvas.text(`DNA·${item.id}`, pad, Math.round(height * 0.03), { scale: 4, color: dna.hex.bg });
  canvas.text(`${dna.hue}° ${dna.harmony} · ${dna.assets.grid.id} · ${dna.assets.button.id} · ${dna.typeRatio}`, pad + 14 * 4 * 6, Math.round(height * 0.038), { scale: 3, color: dna.hex.accent });

  // hero: заголовок полосами (масштаб типографики виден по высоте строк)
  let y = Math.round(height * 0.16);
  const lineH = Math.max(10, Math.round(26 * dna.typeScale));
  for (let i = 0; i < 3; i += 1) {
    canvas.rect(pad, y, Math.round(width * (0.34 - i * 0.06)), lineH, dna.hex.ink, 1);
    y += lineH + 12;
  }
  canvas.rect(pad, y + 14, Math.round(width * 0.26), 8, dna.hex.ink, 0.45);
  canvas.rect(pad, y + 30, Math.round(width * 0.22), 8, dna.hex.ink, 0.3);

  // кнопка: форма из --dna-radius, насечки у ticket, тень у brutal
  const btnX = pad;
  const btnY = y + 58;
  const btnW = Math.round(width * 0.17);
  const btnH = 54;
  if (/brutal/.test(dna.assets.button.id)) canvas.rect(btnX + 6, btnY + 6, btnW, btnH, dna.hex.ink, 1);
  canvas.rect(btnX, btnY, btnW, btnH, dna.hex.accent, 1);
  if (dna.assets.button.id === "btn-ticket-notch") {
    canvas.rect(btnX - 6, btnY + btnH / 2 - 6, 12, 12, dna.hex.bg, 1);
    canvas.rect(btnX + btnW - 6, btnY + btnH / 2 - 6, 12, 12, dna.hex.bg, 1);
  }
  canvas.text("CTA", btnX + btnW / 2 - 12, btnY + btnH / 2 - 12, { scale: 3, color: dna.hex.onAccent });

  // карточки секции: число колонок сетки
  const cols = Math.min(Number(dna.tokens["--dna-grid-cols"]) || 12, 7);
  const gap = 16;
  const cw = Math.floor((width - pad * 2 - gap * (cols - 1)) / cols);
  const cy = Math.round(height * 0.56);
  const chh = Math.round(height * 0.3);
  for (let c = 0; c < cols; c += 1) {
    const x = pad + c * (cw + gap);
    canvas.rect(x, cy, cw, chh, dna.hex.panel, 1);
    canvas.stroke(x, cy, cw, chh, dna.hex.ink, 0.25);
    canvas.rect(x + 10, cy + 10, cw - 20, Math.round(chh * 0.32), dna.hex.brand, 0.85);
    canvas.rect(x + 10, cy + chh * 0.5, cw - 20, 7, dna.hex.ink, 0.6);
    canvas.rect(x + 10, cy + chh * 0.5 + 14, Math.round((cw - 20) * 0.7), 7, dna.hex.ink, 0.35);
  }

  // палитра справа сверху
  const sw = [dna.hex.bg, dna.hex.panel, dna.hex.brand, dna.hex.accent, dna.hex.ink];
  sw.forEach((color, i) => {
    const x = width - pad - (sw.length - i) * 58;
    canvas.rect(x, Math.round(height * 0.14), 50, 50, color, 1);
    canvas.stroke(x, Math.round(height * 0.14), 50, 50, dna.hex.ink, 0.4);
  });

  // подвал: seed + движение (штрих = длительность)
  const fy = height - Math.round(height * 0.06);
  canvas.rect(pad, fy - 18, width - pad * 2, 1, dna.hex.ink, 0.3);
  canvas.text(`seed ${dna.seed} · oklch h=${dna.hue} c=${dna.chroma} · ${dna.dark ? "dark" : "light"} · motion ${dna.assets.animation.id}`, pad, fy - 6, { scale: 2, color: dna.hex.ink });
  canvas.text("ЦЕХ · DESIGN GENOME", width - pad - 19 * 12, fy - 6, { scale: 2, color: dna.hex.brand });

  return canvas.toPng();
}

export default { renderGenomeCard };
