/*
 * InnoSchool – Server-Anbindung für PocketBase (pb_hooks).
 * Wird von innoschool.pb.js in jedem Handler per require() geladen,
 * weil PocketBase-Handler in getrennten Kontexten laufen.
 *
 * Grundsätze:
 *  - Jede Änderung läuft in einer Datenbanktransaktion. PocketBase verwendet für
 *    Schreibzugriffe genau eine Verbindung, Transaktionen laufen also nacheinander:
 *    zwei gleichzeitige Zusagen können einen Termin nicht überbesetzen.
 *  - Rechte werden hier am Server geprüft (über die gemeinsame Logik), nie nur im Browser.
 *  - Mails werden erst nach erfolgreichem Speichern verschickt.
 */
var L = require(__hooks + '/lib/logic.js');

var ALPHABET_ID = 'abcdefghijklmnopqrstuvwxyz0123456789';
var ALPHABET_TOKEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
var EINSTELLUNGEN_ID = 'einstellungen01';
var TEAM_LINK_AKTIONEN = ['team.antwort', 'team.kommentar'];

function jetzt() { return new Date().toISOString(); }
function neueId() { return $security.randomStringWithAlphabet(15, ALPHABET_ID); }
function zufall(n) { return $security.randomStringWithAlphabet(n, ALPHABET_TOKEN); }
function isoAusPb(s) { s = String(s || ''); return s ? s.replace(' ', 'T') : ''; }

function appUrl(db) {
  var env = $os.getenv('APP_URL');
  if (env) return env.replace(/\/+$/, '');
  var e = db && db.einstellungen && db.einstellungen.app;
  if (e && e.appUrl) return String(e.appUrl).replace(/\/+$/, '');
  try { return String($app.settings().meta.appURL || '').replace(/\/+$/, ''); } catch (err) { return ''; }
}

function kontext(actor, db) {
  return { actor: actor, jetzt: jetzt(), neueId: neueId, zufall: zufall, appUrl: appUrl(db), demo: false };
}

// --------------------------------------------------------------------------
// Laden & Speichern
// --------------------------------------------------------------------------
function ladeDb(app) {
  var db = L.leereDb();
  var recs = app.findAllRecords('eintraege');
  for (var i = 0; i < recs.length; i++) {
    var r = recs[i];
    if (!r) continue;
    var typ = r.getString('typ');
    if (!db[typ]) continue;
    var obj;
    try { obj = JSON.parse(r.getString('daten') || '{}'); }
    catch (e) { $app.logger().error('InnoSchool: Eintrag nicht lesbar und übersprungen', 'id', r.id, 'typ', typ); continue; }
    if (typ === 'einstellungen') { obj.id = 'app'; db.einstellungen.app = obj; continue; }
    obj.id = r.id;
    db[typ][r.id] = obj;
  }
  var dateien = app.findAllRecords('dateien');
  for (var j = 0; j < dateien.length; j++) {
    var d = dateien[j];
    if (!d) continue;
    db.dateien[d.id] = {
      id: d.id, material: d.getString('material'), version: d.getInt('version'), notiz: d.getString('notiz'),
      name: d.getString('datei'), team: d.getBool('team'), erstellt: isoAusPb(d.getString('created')), groesse: 0
    };
  }
  if (!db.einstellungen.app) db.einstellungen.app = L.standardEinstellungen();
  return db;
}

function speichern(app, db, aenderungen) {
  var coll = null;
  for (var i = 0; i < aenderungen.length; i++) {
    var a = aenderungen[i];
    if (a.typ === 'dateien') continue; // eigene Collection, über Effekte
    var recId = a.typ === 'einstellungen' ? EINSTELLUNGEN_ID : a.id;
    var rec = null;
    try { rec = app.findRecordById('eintraege', recId); } catch (e) { rec = null; }
    if (a.op === 'del') {
      if (rec) app.delete(rec);
      continue;
    }
    var obj = db[a.typ][a.id];
    if (!obj) continue;
    if (!rec) {
      if (!coll) coll = app.findCollectionByNameOrId('eintraege');
      rec = new Record(coll);
      rec.set('id', recId);
      rec.set('typ', a.typ);
    }
    var kopie = {};
    for (var k in obj) if (Object.prototype.hasOwnProperty.call(obj, k) && k !== 'id') kopie[k] = obj[k];
    rec.set('daten', JSON.stringify(kopie));
    app.save(rec);
  }
}

// Effekte, die innerhalb der Transaktion laufen (Logins, Dateirechte)
function effekteInTransaktion(app, effekte) {
  for (var i = 0; i < effekte.length; i++) {
    var e = effekte[i];
    if (e.typ === 'login.anlegen') { if (e.aktiv !== false) loginAnlegen(app, e.email, e.name, e.rolle, null); }
    else if (e.typ === 'login.aendern') {
      var u = loginFinden(app, e.alteEmail) || loginFinden(app, e.email);
      if (!u) { if (e.aktiv) loginAnlegen(app, e.email, e.name, e.rolle, null); continue; } // Inaktive bekommen keinen neuen Login
      if (u.email() !== e.email) u.setEmail(e.email);
      u.set('name', e.name);
      u.set('rolle', e.aktiv ? e.rolle : '');
      if (!e.aktiv) {
        u.setPassword(zufall(40)); // altes Passwort sperren
        // bereits ausgestellte Anmeldungen ungültig machen (sonst bleiben sie bis zu 60 Tage gültig)
        try { u.refreshTokenKey(); } catch (err) { $app.logger().warn('InnoSchool: Anmeldungen nicht widerrufbar', 'fehler', String(err)); }
      }
      app.save(u);
    } else if (e.typ === 'dateien.freigabe') {
      var ds = app.findRecordsByFilter('dateien', 'material = {:m}', '', 0, 0, { m: e.material });
      for (var j = 0; j < ds.length; j++) { if (!ds[j]) continue; ds[j].set('team', !!e.team); app.save(ds[j]); }
    } else if (e.typ === 'dateien.loeschen') {
      var dl = app.findRecordsByFilter('dateien', 'material = {:m}', '', 0, 0, { m: e.material });
      for (var x = 0; x < dl.length; x++) { if (dl[x]) app.delete(dl[x]); }
    }
  }
}
function loginFinden(app, email) {
  if (!email) return null;
  try { return app.findAuthRecordByEmail('users', email); } catch (e) { return null; }
}
function loginAnlegen(app, email, name, rolle, passwort) {
  var u = loginFinden(app, email);
  if (!u) {
    u = new Record(app.findCollectionByNameOrId('users'));
    u.setEmail(email);
    u.setPassword(passwort || zufall(40));
  } else if (passwort) {
    u.setPassword(passwort);
  }
  u.setVerified(true);
  u.set('name', name || '');
  u.set('rolle', rolle || 'team');
  app.save(u);
  return u;
}

// --------------------------------------------------------------------------
// Mails (nach dem Speichern)
// --------------------------------------------------------------------------
function textZuHtml(text) {
  var sicher = String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  sicher = sicher.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>');
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1B1F24">' + sicher.replace(/\n/g, '<br>') + '</div>';
}
function mailsSenden(effekte) {
  var mails = [];
  for (var i = 0; i < effekte.length; i++) if (effekte[i].typ === 'mail') mails.push(effekte[i]);
  if (!mails.length) return;
  var ergebnisse = [];
  var s = $app.settings();
  for (var j = 0; j < mails.length; j++) {
    var m = mails[j];
    var ok = true, fehler = '';
    try {
      var msg = new MailerMessage({
        from: { address: s.meta.senderAddress, name: s.meta.senderName || 'InnoSchool' },
        to: [{ address: m.an, name: m.name || '' }],
        subject: m.betreff,
        text: m.text,
        html: textZuHtml(m.text)
      });
      $app.newMailClient().send(msg);
    } catch (err) {
      ok = false;
      fehler = String((err && err.message) || err).slice(0, 400);
      $app.logger().warn('InnoSchool: Mailversand fehlgeschlagen', 'an', m.an, 'fehler', fehler);
    }
    ergebnisse.push({ nachricht: m.nachricht, ok: ok, fehler: fehler });
  }
  try {
    $app.runInTransaction(function (tx) {
      var db = ladeDb(tx);
      var alle = [];
      for (var k = 0; k < ergebnisse.length; k++) {
        var r = L.ausfuehren(db, 'system.mailErgebnis', ergebnisse[k], kontext({ system: true }, db));
        alle = alle.concat(r.aenderungen);
      }
      speichern(tx, db, alle);
    });
  } catch (err) {
    $app.logger().error('InnoSchool: Mailstatus nicht gespeichert', 'fehler', String(err));
  }
}

// --------------------------------------------------------------------------
// Aktionen
// --------------------------------------------------------------------------
function personZuAuth(db, auth) {
  if (!auth) throw L.IsFehler('abgemeldet', 'Bitte anmelden.');
  var email = String(auth.email() || '').toLowerCase();
  var gefunden = null;
  for (var id in db.personen) if (db.personen[id].email === email) gefunden = db.personen[id];
  if (!gefunden || gefunden.aktiv === false) throw L.IsFehler('verboten', 'Für diese Anmeldung ist kein aktives Teammitglied eingetragen.');
  return { person: gefunden };
}

// Führt eine Aktion transaktional aus. actorFn(db) liefert den Akteur.
function ausfuehren(actorFn, aktion, daten) {
  var ergebnis = null, effekte = [], fehler = null;
  $app.runInTransaction(function (tx) {
    try {
      var db = ladeDb(tx);
      var actor = actorFn(db);
      var r = L.ausfuehren(db, aktion, daten || {}, kontext(actor, db));
      speichern(tx, db, r.aenderungen);
      effekteInTransaktion(tx, r.effekte);
      ergebnis = r.ergebnis;
      effekte = r.effekte;
    } catch (err) {
      fehler = err;
      if (!(err && err.istFehler)) throw err; // unerwartet: Transaktion zurückrollen
    }
  });
  if (fehler) throw fehler;
  mailsSenden(effekte);
  return ergebnis;
}

function antwortFehler(e, err) {
  if (err && err.istFehler) {
    var status = { verboten: 403, abgemeldet: 401, nicht_gefunden: 404, veraltet: 409, link_ungueltig: 404, link_abgelaufen: 410, schon_eingerichtet: 409 }[err.code] || 400;
    return e.json(status, { code: err.code, nachricht: err.message, details: err.details || null });
  }
  $app.logger().error('InnoSchool: unerwarteter Fehler', 'fehler', String((err && err.stack) || err));
  return e.json(500, { code: 'server', nachricht: 'Interner Fehler. Bitte später erneut versuchen.' });
}

function body(e) {
  var info = e.requestInfo();
  return (info && info.body) || {};
}

// --------------------------------------------------------------------------
// Routen-Handler
// --------------------------------------------------------------------------
function status(e) {
  var db = ladeDb($app);
  var hatOrg = false;
  for (var id in db.personen) if (db.personen[id].rolle === 'organisation') hatOrg = true;
  return e.json(200, { app: 'innoschool', version: L.VERSION, einrichtungNoetig: !hatOrg, einrichtungsCode: !hatOrg });
}

function einrichten(e) {
  try {
    var b = body(e);
    var code = $os.getenv('SETUP_CODE');
    if (!code) throw L.IsFehler('verboten', 'Die Ersteinrichtung ist gesperrt: In der Datei .env fehlt SETUP_CODE.');
    if (String(b.code || '') !== code) throw L.IsFehler('verboten', 'Der Einrichtungscode stimmt nicht.');
    var passwort = String(b.passwort || '');
    if (passwort.length < 10) throw L.IsFehler('pflicht', 'Das Passwort braucht mindestens 10 Zeichen.');
    $app.runInTransaction(function (tx) {
      var db = ladeDb(tx);
      var r = L.ersteinrichtung(db, { name: b.name, email: b.email, appUrl: b.appUrl }, kontext(null, db));
      speichern(tx, db, r.aenderungen);
      var person = db.personen[r.ergebnis.id];
      loginAnlegen(tx, person.email, person.name, 'organisation', passwort);
    });
    return e.json(200, { ok: true });
  } catch (err) { return antwortFehler(e, err); }
}

function zustand(e) {
  try {
    var db = ladeDb($app);
    var actor = personZuAuth(db, e.auth);
    return e.json(200, L.zustand(db, actor, { jetzt: jetzt() }));
  } catch (err) { return antwortFehler(e, err); }
}

function aktion(e) {
  try {
    var b = body(e);
    var name = String(b.aktion || '');
    if (name.indexOf('system.') === 0 || name === 'datei.hinzufuegen') throw L.IsFehler('verboten', 'Nicht erlaubt.');
    var auth = e.auth;
    var ergebnis = ausfuehren(function (db) { return personZuAuth(db, auth); }, name, b.daten);
    return e.json(200, { ergebnis: ergebnis });
  } catch (err) { return antwortFehler(e, err); }
}

function einladungAnsehen(e) {
  try {
    var token = e.request.pathValue('token');
    var ansicht = null, fehler = null;
    $app.runInTransaction(function (tx) {
      try {
        var db = ladeDb(tx);
        ansicht = L.einladungAnsicht(db, token, { jetzt: jetzt() });
        var r = L.einladungGeoeffnet(db, token, kontext(null, db));
        speichern(tx, db, r.aenderungen);
      } catch (err) { fehler = err; if (!(err && err.istFehler)) throw err; }
    });
    if (fehler) throw fehler;
    return e.json(200, ansicht);
  } catch (err) { return antwortFehler(e, err); }
}

function einladungAntworten(e) {
  try {
    var token = e.request.pathValue('token');
    var b = body(e);
    var name = String(b.aktion || '');
    if (TEAM_LINK_AKTIONEN.indexOf(name) < 0) throw L.IsFehler('verboten', 'Über einen persönlichen Link ist das nicht möglich.');
    var ergebnis = ausfuehren(function (db) { return L.actorAusEinladung(db, token, jetzt()); }, name, b.daten);
    return e.json(200, { ergebnis: ergebnis });
  } catch (err) { return antwortFehler(e, err); }
}

function kalender(e) {
  try {
    var datei = String(e.request.pathValue('datei') || '');
    var token = datei.replace(/\.ics$/, '');
    var db = ladeDb($app);
    var p = L.personNachIcsToken(db, token);
    if (!p) return e.json(404, { code: 'nicht_gefunden', nachricht: 'Kalender nicht gefunden.' });
    e.response.header().set('Cache-Control', 'private, max-age=900');
    return e.blob(200, 'text/calendar; charset=utf-8', L.icsFuer(db, p.id, jetzt()));
  } catch (err) { return antwortFehler(e, err); }
}

// Täglich: Erinnerungen und Sammelmail
function taeglich() {
  var effekte = [];
  try {
    $app.runInTransaction(function (tx) {
      var db = ladeDb(tx);
      var r = L.taeglich(db, kontext({ system: true }, db));
      speichern(tx, db, r.aenderungen);
      effekte = r.effekte;
      $app.logger().info('InnoSchool: tägliche Automatik', 'erinnert', r.ergebnis.erinnert, 'sammelmails', r.ergebnis.sammelmails);
    });
  } catch (err) {
    $app.logger().error('InnoSchool: tägliche Automatik fehlgeschlagen', 'fehler', String(err));
    return;
  }
  mailsSenden(effekte);
}

// Beim Start: Mail- und App-Einstellungen aus Umgebungsvariablen übernehmen (optional)
function einstellungenAusUmgebung() {
  var s = $app.settings();
  var geaendert = false;
  var appUrlEnv = $os.getenv('APP_URL');
  if (appUrlEnv && s.meta.appURL !== appUrlEnv) { s.meta.appURL = appUrlEnv; geaendert = true; }
  var name = $os.getenv('APP_NAME');
  if (name && s.meta.appName !== name) { s.meta.appName = name; geaendert = true; }
  var absender = $os.getenv('MAIL_SENDER_ADDRESS');
  if (absender && s.meta.senderAddress !== absender) { s.meta.senderAddress = absender; geaendert = true; }
  var absenderName = $os.getenv('MAIL_SENDER_NAME');
  if (absenderName && s.meta.senderName !== absenderName) { s.meta.senderName = absenderName; geaendert = true; }
  var host = $os.getenv('SMTP_HOST');
  if (host) {
    var port = parseInt($os.getenv('SMTP_PORT') || '587', 10);
    var tls = ($os.getenv('SMTP_TLS') || (port === 465 ? 'true' : 'false')) === 'true';
    s.smtp.enabled = true;
    s.smtp.host = host;
    s.smtp.port = port;
    s.smtp.username = $os.getenv('SMTP_USERNAME') || '';
    if ($os.getenv('SMTP_PASSWORD')) s.smtp.password = $os.getenv('SMTP_PASSWORD');
    s.smtp.tls = tls;
    geaendert = true;
  }
  // Bremse gegen automatisiertes Durchprobieren (Anmeldecodes, Passwörter, Links)
  try { if (!s.rateLimits.enabled) { s.rateLimits.enabled = true; geaendert = true; } } catch (err) { $app.logger().warn('InnoSchool: Rate-Limit nicht aktivierbar', 'fehler', String(err)); }
  if (geaendert) $app.save(s);
}

module.exports = {
  status: status, einrichten: einrichten, zustand: zustand, aktion: aktion,
  einladungAnsehen: einladungAnsehen, einladungAntworten: einladungAntworten, kalender: kalender,
  taeglich: taeglich, einstellungenAusUmgebung: einstellungenAusUmgebung,
  // für Tests
  _ladeDb: ladeDb, _speichern: speichern
};
