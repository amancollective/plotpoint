// Builds the playground into dist/: the site folder plus the browser-safe
// chart code. Used by the GitHub Pages workflow and by Vercel.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(root, process.argv[2] || 'dist');
fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'site'), out, { recursive: true });
fs.mkdirSync(path.join(out, 'src'));
for (const f of ['spec.js', 'render.js', 'scale.js']) fs.copyFileSync(path.join(root, 'src', f), path.join(out, 'src', f));
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log(`Built the playground into ${path.relative(process.cwd(), out) || out}.`);
