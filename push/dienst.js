// InnoSchool – Push-Dienst. Nur im internen Docker-Netz erreichbar (kein Port nach außen).
// PocketBase schickt jede Minute die fälligen Mitteilungen an POST /senden; der Dienst verschlüsselt und versendet sie
// über die Push-Server von Apple, Google und Mozilla und meldet zurück, welche Geräte nicht mehr gültig sind.
const http = require('node:http');
const webpush = require('web-push');

const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, PUSH_SCHLUESSEL, APP_URL, MAIL_ABSENDER } = process.env;
if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) { console.error('VAPID-Schlüssel fehlen (.env). Push-Dienst beendet.'); process.exit(1); }
// Kontakt für die Push-Server (muss https:// oder mailto: sein)
const kontakt = /^https:\/\//.test(APP_URL || '') ? APP_URL : (MAIL_ABSENDER ? 'mailto:' + MAIL_ABSENDER : 'mailto:admin@innoschool.invalid');
webpush.setVapidDetails(kontakt, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

async function senden(nachrichten) {
  const ergebnisse = [];
  for (const n of nachrichten) {
    const inhalt = JSON.stringify({ id: n.id, titel: n.titel, text: n.text, link: n.link });
    let ok = false; const ungueltig = [];
    for (const abo of n.abos || []) {
      try { await webpush.sendNotification(abo, inhalt, { TTL: 24 * 3600, urgency: 'high' }); ok = true; }
      catch (e) {
        if (e.statusCode === 404 || e.statusCode === 410) ungueltig.push(abo.endpoint);
        else console.warn('Push fehlgeschlagen:', e.statusCode || '', e.body || e.message);
      }
    }
    ergebnisse.push({ id: n.id, ok, ungueltig });
  }
  return ergebnisse;
}

http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/gesund') { res.end('ok'); return; }
  if (req.method !== 'POST' || req.url !== '/senden' || req.headers['x-schluessel'] !== PUSH_SCHLUESSEL) { res.writeHead(404).end(); return; }
  let roh = '';
  req.on('data', (c) => { roh += c; if (roh.length > 5e6) req.destroy(); });
  req.on('end', async () => {
    try {
      const ergebnisse = await senden(JSON.parse(roh).nachrichten || []);
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ergebnisse }));
    } catch (e) { res.writeHead(400).end(JSON.stringify({ fehler: String(e.message || e) })); }
  });
}).listen(3000, () => console.log('InnoSchool Push-Dienst bereit'));
