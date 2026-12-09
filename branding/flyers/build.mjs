// Arma generador-flyers.html: un solo archivo que funciona sin internet.
// Mete adentro, en base64, las fuentes Source Sans 3 y los trazos del logo.
// Uso: node branding/flyers/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const read = (p) => fs.readFileSync(path.join(root, p));
const b64 = (p) => read(p).toString('base64');

const fontDir = 'node_modules/@expo-google-fonts/source-sans-3';
const fonts = {
  __FONT_400__: b64(`${fontDir}/400Regular/SourceSans3_400Regular.ttf`),
  __FONT_600__: b64(`${fontDir}/600SemiBold/SourceSans3_600SemiBold.ttf`),
  __FONT_700__: b64(`${fontDir}/700Bold/SourceSans3_700Bold.ttf`),
};

// Logo: el libro con la cruz (marca) + "Trivia Católica" (wordmark), todo de un color.
const mark = read('branding/icono/marca-monocromo.svg').toString();
const word = read('branding/logo-texto-es.svg').toString();
const inner = (svg) => svg.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>[\s\S]*?<\/title>/, '');
const mono = (s) => s.replace(/fill="#[0-9A-Fa-f]{6}"/g, 'fill="{C}"');
// Marca: ocupa x 218–805, y 256–765 en su lienzo de 1024. La llevamos a 120 px de alto.
const ms = 120 / 509;
const markG = `<g transform="translate(${(-218 * ms).toFixed(2)} ${(-256 * ms).toFixed(2)}) scale(${ms.toFixed(5)})">${mono(inner(mark))}</g>`;
// Wordmark: las letras van de y≈18 a y≈98. Lo centramos al lado de la marca.
const ws = 0.9;
const wordG = `<g transform="translate(${(162 - 8 * ws).toFixed(2)} ${(60 - 58 * ws).toFixed(2)}) scale(${ws})">${mono(inner(word))}</g>`;
const logoW = Math.ceil(162 - 8 * ws + 641 * ws);
const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${logoW}" height="120" viewBox="0 0 ${logoW} 120">${markG}${wordG}</svg>`
  .replace(/\s+/g, ' ');

let html = fs.readFileSync(path.join(here, 'generador-flyers.src.html'), 'utf8');
for (const [k, v] of Object.entries(fonts)) html = html.split(k).join(v);
html = html.split('__LOGO_SVG__').join(JSON.stringify(logoSvg));
const out = path.join(here, 'generador-flyers.html');
fs.writeFileSync(out, html);
console.log(`Listo: ${out} (${(html.length / 1e6).toFixed(2)} MB)`);
