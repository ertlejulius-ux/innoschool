/// <reference path="../pb_data/types.d.ts" />
// InnoSchool Einsatzplanung v2 – API-Routen, Automatik und Kommandozeile.
// Jeder Handler lädt lib/server.js neu per require(), weil PocketBase Handler in getrennten Kontexten ausführt.

onBootstrap((e) => {
  e.next();
  try { require(`${__hooks}/lib/server.js`).einstellungenAusUmgebung(); }
  catch (err) { console.log('InnoSchool: Einstellungen aus Umgebung nicht übernommen:', err); }
});

routerAdd('GET', '/api/is/status', (e) => require(`${__hooks}/lib/server.js`).status(e));
routerAdd('GET', '/api/is/manifest/{token}', (e) => require(`${__hooks}/lib/server.js`).manifest(e));
routerAdd('POST', '/api/is/verbinden', (e) => require(`${__hooks}/lib/server.js`).verbinden(e));
routerAdd('POST', '/api/is/anmelden', (e) => require(`${__hooks}/lib/server.js`).anmelden(e));
routerAdd('POST', '/api/is/erneuern', (e) => require(`${__hooks}/lib/server.js`).erneuern(e), $apis.requireAuth('users'));
routerAdd('GET', '/api/is/daten', (e) => require(`${__hooks}/lib/server.js`).daten(e), $apis.requireAuth('users'));
routerAdd('POST', '/api/is/aktion', (e) => require(`${__hooks}/lib/server.js`).aktion(e), $apis.requireAuth('users'));
routerAdd('POST', '/api/is/passwort', (e) => require(`${__hooks}/lib/server.js`).passwort(e), $apis.requireAuth('users'));
routerAdd('POST', '/api/is/push', (e) => require(`${__hooks}/lib/server.js`).pushAbo(e), $apis.requireAuth('users'));
routerAdd('POST', '/api/is/upload', (e) => require(`${__hooks}/lib/server.js`).upload(e), $apis.requireAuth('users'), $apis.bodyLimit(52428800));

// Automatik und Versand: jede Minute
cronAdd('innoschool_minute', '* * * * *', () => { require(`${__hooks}/lib/server.js`).minute(); });

// Kommandozeile: pocketbase admin E-MAIL PASSWORT ["Name"]  → Admin anlegen oder Passwort neu setzen
$app.rootCmd.addCommand(new Command({
  use: 'admin',
  short: 'InnoSchool: Admin anlegen oder Passwort neu setzen',
  run: (cmd, args) => {
    const p = require(`${__hooks}/lib/server.js`).adminKommando(args[0], args[1], args.slice(2).join(' '));
    console.log('OK: ' + p.name + ' <' + p.email + '> ist Admin und kann sich mit dem Passwort anmelden.');
  },
}));
