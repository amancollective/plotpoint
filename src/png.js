// Turns SVG into PNG with resvg. resvg is an optional package: without it,
// Plotpoint still serves SVG and says plainly that PNG isn't set up.

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const FONTS = ['figtree-regular.ttf', 'figtree-semibold.ttf'].map((f) => path.join(here, '..', 'fonts', f));

export class PngUnavailable extends Error {
  constructor() {
    super('PNG images need the optional package @resvg/resvg-js. Run "npm install" in the Plotpoint folder, or ask for format=svg.');
    this.status = 501;
  }
}

let resvg;
async function load() {
  if (resvg === undefined) {
    try { resvg = (await import('@resvg/resvg-js')).Resvg; } catch { resvg = null; }
  }
  return resvg;
}

export async function pngAvailable() { return Boolean(await load()); }

/**
 * @param {string} svg
 * @param {number} scale  1 for the same pixel size, 2 for sharp images on high-density screens
 */
export async function toPng(svg, scale = 2) {
  const Resvg = await load();
  if (!Resvg) throw new PngUnavailable();
  const r = new Resvg(svg, {
    fitTo: { mode: 'zoom', value: scale },
    font: { fontFiles: FONTS, loadSystemFonts: true, defaultFontFamily: 'Figtree' },
  });
  return Buffer.from(r.render().asPng());
}
