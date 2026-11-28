// Baut die Single-File-Oberfläche (index.html) und kopiert die gemeinsame Logik für den Server.
// Aufruf: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const lies = (p) => readFileSync(join(root, p), 'utf8');
const sicher = (js) => js.replace(/<\/script/gi, '<\\/script');

const css = lies('src/app.css');
const logic = lies('src/logic.js');
const teile = readdirSync(join(root, 'src/app')).filter((f) => f.endsWith('.js')).sort();
const app = '(function () {\n' + teile.map((f) => `// ---- ${f} ----\n` + lies(join('src/app', f))).join('\n') + '\n})();';

let html = lies('src/shell.html');
html = html.replace('/*__CSS__*/', () => css)
  .replace('/*__LOGIC__*/', () => sicher(logic))
  .replace('/*__APP__*/', () => sicher(app));

writeFileSync(join(root, 'index.html'), html);
mkdirSync(join(root, 'server/pb_public'), { recursive: true });
writeFileSync(join(root, 'server/pb_public/index.html'), html);
// App-Installation (PWA): Manifest, Symbole, Service Worker neben index.html (Repository-Wurzel für GitHub Pages und pb_public für den Server)
const pwa = existsSync(join(root, 'src/pwa')) ? readdirSync(join(root, 'src/pwa')) : [];
pwa.forEach((f) => { copyFileSync(join(root, 'src/pwa', f), join(root, f)); copyFileSync(join(root, 'src/pwa', f), join(root, 'server/pb_public', f)); });
mkdirSync(join(root, 'server/pb_hooks/lib'), { recursive: true });
copyFileSync(join(root, 'src/logic.js'), join(root, 'server/pb_hooks/lib/logic.js'));
console.log(`index.html gebaut (${Math.round(html.length / 1024)} KB, ${teile.length} Module, ${pwa.length} App-Dateien)`);
