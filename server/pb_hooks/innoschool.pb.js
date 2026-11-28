/// <reference path="../pb_data/types.d.ts" />
// InnoSchool Einsatzplanung – API-Routen und Automatik für PocketBase.
// Jeder Handler lädt die Server-Logik neu per require(), weil PocketBase
// Handler in getrennten Kontexten ausführt.

onBootstrap((e) => {
  e.next();
  try { require(`${__hooks}/lib/server.js`).einstellungenAusUmgebung(); }
  catch (err) { console.log('InnoSchool: Einstellungen aus Umgebung nicht übernommen:', err); }
});

routerAdd('GET', '/api/is/status', (e) => require(`${__hooks}/lib/server.js`).status(e));
routerAdd('POST', '/api/is/setup', (e) => require(`${__hooks}/lib/server.js`).einrichten(e));
routerAdd('GET', '/api/is/state', (e) => require(`${__hooks}/lib/server.js`).zustand(e), $apis.requireAuth('users'));
routerAdd('POST', '/api/is/action', (e) => require(`${__hooks}/lib/server.js`).aktion(e), $apis.requireAuth('users'));
routerAdd('GET', '/api/is/einladung/{token}', (e) => require(`${__hooks}/lib/server.js`).einladungAnsehen(e));
routerAdd('POST', '/api/is/einladung/{token}', (e) => require(`${__hooks}/lib/server.js`).einladungAntworten(e));
routerAdd('GET', '/api/is/kalender/{datei}', (e) => require(`${__hooks}/lib/server.js`).kalender(e));

// Täglich 06:30 UTC (= 07:30 Winterzeit / 08:30 Sommerzeit in Wien)
cronAdd('innoschool_taeglich', '30 6 * * *', () => {
  require(`${__hooks}/lib/server.js`).taeglich();
});
