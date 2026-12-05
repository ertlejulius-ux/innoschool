// Baut die Oberfläche als eine Datei (index.html) und kopiert sie samt App-Dateien und Logik zum Server.
// Aufruf: node build.mjs
import { readFileSync, writeFileSync, mkdirSync, readdirSync, copyFileSync } from 'node:fs';
const u = (p) => new URL(p, import.meta.url);
const l = (p) => readFileSync(u(p), 'utf8');
const s = (js) => js.replace(/<\/script/gi, '<\\/script');
const html = l('./src/shell.html').replace('/*__CSS__*/', () => l('./src/app.css')).replace('/*__LOGIC__*/', () => s(l('./src/logic.js')))
  .replace('/*__DEMO__*/', () => s(l('./src/demo.js'))).replace('/*__XLSX__*/', () => s(l('./src/xlsx.js'))).replace('/*__PDF__*/', () => s(l('./src/pdf.js'))).replace('/*__APP__*/', () => s(l('./src/app.js')));
mkdirSync(u('./server/pb_public/'), { recursive: true });
mkdirSync(u('./server/pb_hooks/lib/'), { recursive: true });
writeFileSync(u('./index.html'), html);                 // Demo (läuft auch ohne Server)
writeFileSync(u('./server/pb_public/index.html'), html);
for (const f of readdirSync(u('./src/pwa/'))) copyFileSync(u('./src/pwa/' + f), u('./server/pb_public/' + f));
copyFileSync(u('./src/logic.js'), u('./server/pb_hooks/lib/logic.js'));
console.log(`index.html gebaut (${Math.round(html.length / 1024)} KB)`);
