/*
 * InnoSchool Einsatzplanung v2 – Server (PocketBase pb_hooks).
 * Wird von innoschool.pb.js in jedem Handler per require() geladen (PocketBase führt Handler in getrennten Kontexten aus).
 *
 *  - Alle fachlichen Daten liegen als ein JSON-Dokument in der Collection "daten" (klein: ~15 Personen, ~10 Termine/Monat).
 *  - Jede Änderung läuft in einer Transaktion. PocketBase schreibt über genau eine Verbindung, Transaktionen laufen also
 *    nacheinander: zwei gleichzeitige Zusagen können einen Termin nicht überbesetzen.
 *  - Anmeldung: persönlicher Link (Token) oder E-Mail + Passwort (Koordination/Admin). Beides liefert ein PocketBase-Auth-Token
 *    eines Datensatzes in "users" (Feld person = Personen-ID). Neuer Link oder Deaktivieren → alle Anmeldungen ungültig.
 *  - Jede Minute: Automatik (Vorrecht, Nachfassen, Erinnerungen) und Versand (E-Mail direkt, Handy-Mitteilungen über den Push-Dienst).
 */
var IS = require(__hooks + '/lib/logic.js');
IS.setzeZufall(function (n, zeichen) { return $security.randomStringWithAlphabet(n, zeichen); });

var DATEN_ID = 'innoschooldaten';

function appUrl() { return String($os.getenv('APP_URL') || '').replace(/\/+$/, ''); }
function jetzt() { return Date.now(); }

/* ---------- Laden & Speichern ---------- */
function ladeDb(app) {
  var rec = null;
  try { rec = app.findRecordById('daten', DATEN_ID); } catch (e) { rec = null; }
  var db = null;
  if (rec) { try { db = JSON.parse(rec.getString('json') || 'null'); } catch (e) { db = null; } }
  if (!db || db.version !== 2) db = IS.neueDb();
  IS.normalisieren(db);
  var std = IS.standardEinstellungen();
  for (var k in std) if (db.einstellungen[k] === undefined) db.einstellungen[k] = std[k];
  db.einstellungen.appUrl = appUrl() + '/';
  if (!db.pushAbos) db.pushAbos = [];
  return db;
}
function speichereDb(app, db) {
  var rec = null;
  try { rec = app.findRecordById('daten', DATEN_ID); } catch (e) { rec = null; }
  if (!rec) { rec = new Record(app.findCollectionByNameOrId('daten')); rec.set('id', DATEN_ID); }
  rec.set('json', JSON.stringify(db));
  app.save(rec);
}

/* ---------- Anmeldungen (users) ---------- */
function loginVon(app, personId) {
  try { return app.findFirstRecordByData('users', 'person', personId); } catch (e) { return null; }
}
function loginFuer(app, p) {
  var u = loginVon(app, p.id);
  if (!u) {
    u = new Record(app.findCollectionByNameOrId('users'));
    u.setEmail('p' + $security.randomStringWithAlphabet(16, 'abcdefghijklmnopqrstuvwxyz0123456789') + '@personen.invalid');
    u.setPassword($security.randomString(40));
    u.setVerified(true);
    u.set('person', p.id);
  }
  u.set('name', p.name);
  u.set('rolle', p.aktiv === false ? '' : p.rolle);
  app.save(u);
  return u;
}
function sperren(app, personId) {
  var u = loginVon(app, personId);
  if (!u) return;
  u.set('rolle', '');
  u.refreshTokenKey(); // alle ausgestellten Anmeldungen werden ungültig
  app.save(u);
}
// Abgleich nach einer Aktion: neue Links oder Deaktivierung sperren alte Anmeldungen, Rollen werden übernommen
function dateienLoeschen(app, ids) {
  (ids || []).forEach(function (id) {
    try { app.delete(app.findRecordById('dateien', id)); } catch (e) { /* schon weg */ }
  });
}
function abgleich(app, alt, neu) {
  alt.personen.forEach(function (p) {
    if (IS.person(neu, p.id)) return;
    var u = loginVon(app, p.id);
    if (u) { try { app.delete(u); } catch (e) { sperren(app, p.id); } }
    neu.pushAbos = neu.pushAbos.filter(function (x) { return x.personId !== p.id; });
  });
  neu.personen.forEach(function (p) {
    var a = IS.person(alt, p.id);
    if (!a) return;
    if (a.token !== p.token || (a.aktiv !== false && p.aktiv === false)) {
      sperren(app, p.id);
      if (a.token !== p.token) neu.pushAbos = neu.pushAbos.filter(function (x) { return x.personId !== p.id; });
    } else if (a.rolle !== p.rolle || a.name !== p.name) {
      var u = loginVon(app, p.id);
      if (u) { u.set('rolle', p.aktiv === false ? '' : p.rolle); u.set('name', p.name); app.save(u); }
    }
  });
}

function personAusAuth(db, auth) {
  if (!auth) throw IS_Fehler('Bitte anmelden.', 401);
  var p = IS.person(db, auth.getString('person'));
  if (!p || p.aktiv === false) throw IS_Fehler('Dieser Zugang ist nicht mehr aktiv. Bitte die Koordination um einen neuen Link.', 401);
  return p;
}
// Transaktion: bei jedem Fehler wird alles zurückgerollt; fachliche Fehler kommen mit Text und Code beim Aufrufer an
function inTx(fn) {
  var fehler = null, erg;
  try {
    $app.runInTransaction(function (tx) {
      try { erg = fn(tx); } catch (err) { fehler = err; throw err; }
    });
  } catch (aussen) { throw fehler || aussen; }
  return erg;
}
function IS_Fehler(text, code) { var e = new Error(text); e.code = code || 400; e.fachlich = true; return e; }

function antwortFehler(e, err) {
  if (err && err.fachlich) return e.json(err.code || 400, { nachricht: err.message });
  $app.logger().error('InnoSchool: unerwarteter Fehler', 'fehler', String((err && err.stack) || err));
  return e.json(500, { nachricht: 'Interner Fehler. Bitte später nochmal versuchen.' });
}
function body(e) { var i = e.requestInfo(); return (i && i.body) || {}; }
function ip(e) { try { return e.realIP(); } catch (x) { return 'unbekannt'; } }

// Bremse gegen Durchprobieren (pro IP): höchstens 8 Fehlversuche in 15 Minuten
function gebremst(e, art) {
  var k = 'bremse:' + art + ':' + ip(e), l = $app.store().get(k) || [], grenze = jetzt() - 15 * 60000;
  l = l.filter(function (t) { return t > grenze; });
  return l.length >= 8;
}
function fehlversuch(e, art) {
  var k = 'bremse:' + art + ':' + ip(e), l = $app.store().get(k) || [], grenze = jetzt() - 15 * 60000;
  l = l.filter(function (t) { return t > grenze; });
  l.push(jetzt());
  $app.store().set(k, l);
}

function sicht(db, pid) {
  var s = IS.sichtFuer(db, pid);
  s.jetzt = jetzt();
  s.ich = pid;
  return s;
}

/* ---------- Routen ---------- */
function status(e) {
  var db = ladeDb($app);
  return e.json(200, { app: 'innoschool2', vapid: $os.getenv('VAPID_PUBLIC_KEY') || '', mail: !!$app.settings().smtp.enabled,
    eingerichtet: db.personen.some(function (p) { return p.rolle === 'admin'; }), koordTel: db.einstellungen.koordTel || '' });
}

function verbinden(e) {
  try {
    if (gebremst(e, 'link')) throw IS_Fehler('Zu viele Versuche. Bitte in 15 Minuten nochmal.', 429);
    var token = String(body(e).token || '');
    var antwort = null;
    inTx(function (tx) {
      var db = ladeDb(tx);
      var p = token.length >= 20 ? db.personen.filter(function (x) { return x.token === token && x.aktiv !== false; })[0] : null;
      if (!p) return;
      var u = loginFuer(tx, p);
      antwort = { token: u.newAuthToken(), person: p.id, name: p.name };
      db.protokoll.push({ zeit: jetzt(), wer: p.name, text: p.name + ' hat ein Gerät verbunden', terminId: null });
      speichereDb(tx, db);
    });
    if (!antwort) { fehlversuch(e, 'link'); throw IS_Fehler('Dieser Link ist nicht mehr gültig. Bitte die Koordination um deinen aktuellen Link.', 404); }
    return e.json(200, antwort);
  } catch (err) { return antwortFehler(e, err); }
}

function anmelden(e) {
  try {
    if (gebremst(e, 'passwort')) throw IS_Fehler('Zu viele Versuche. Bitte in 15 Minuten nochmal.', 429);
    var b = body(e), email = String(b.email || '').trim().toLowerCase(), pw = String(b.passwort || '');
    var db = ladeDb($app);
    var p = db.personen.filter(function (x) { return x.aktiv !== false && (x.email || '').toLowerCase() === email && email; })[0];
    var u = p && loginVon($app, p.id);
    if (!u || !p.passwortGesetzt || !u.validatePassword(pw)) { fehlversuch(e, 'passwort'); throw IS_Fehler('E-Mail oder Passwort stimmt nicht.', 400); }
    u.set('rolle', p.rolle); $app.save(u);
    return e.json(200, { token: u.newAuthToken(), person: p.id, name: p.name });
  } catch (err) { return antwortFehler(e, err); }
}

function erneuern(e) {
  try {
    var db = ladeDb($app), p = personAusAuth(db, e.auth);
    return e.json(200, { token: e.auth.newAuthToken(), person: p.id });
  } catch (err) { return antwortFehler(e, err); }
}

function daten(e) {
  try {
    var db = ladeDb($app), p = personAusAuth(db, e.auth);
    return e.json(200, sicht(db, p.id));
  } catch (err) { return antwortFehler(e, err); }
}

var VERBOTEN = { };
function aktion(e) {
  try {
    var b = body(e), name = String(b.aktion || ''), d = b.daten && typeof b.daten === 'object' ? b.daten : {};
    if (VERBOTEN[name]) throw IS_Fehler('Nicht erlaubt.', 403);
    delete d.inhalt; // Dateien laufen am Server über /api/is/upload
    if ((name === 'material.version' || name === 'material.datei') && !d.link) throw IS_Fehler('Dateien bitte über „Hochladen" hinzufügen.');
    var auth = e.auth, ergebnis = null, s = null;
    inTx(function (tx) {
      var db = ladeDb(tx), p = personAusAuth(db, auth);
      var r = IS.ausfuehren(db, name, d, { wer: p.id, jetzt: jetzt() });
      abgleich(tx, db, r.db);
      if (r.ergebnis && r.ergebnis.entfernt) dateienLoeschen(tx, r.ergebnis.entfernt);
      speichereDb(tx, r.db);
      ergebnis = r.ergebnis; s = sicht(r.db, p.id);
    });
    return e.json(200, { ergebnis: ergebnis, daten: s });
  } catch (err) { return antwortFehler(e, err); }
}

function passwort(e) {
  try {
    var pw = String(body(e).passwort || ''), auth = e.auth, s = null;
    if (pw.length < 8) throw IS_Fehler('Das Passwort braucht mindestens 8 Zeichen.');
    inTx(function (tx) {
      var db = ladeDb(tx), p = personAusAuth(db, auth);
      if (!IS.istKoord(p)) throw IS_Fehler('Ein Passwort gibt es nur für Koordination und Admin. Du meldest dich über deinen Link an.', 403);
      if (!p.email) throw IS_Fehler('Bitte zuerst deine E-Mail-Adresse eintragen und speichern.');
      var u = loginVon(tx, p.id);
      u.setPassword(pw); tx.save(u);
      p.passwortGesetzt = true;
      db.protokoll.push({ zeit: jetzt(), wer: p.name, text: 'Passwort geändert', terminId: null });
      speichereDb(tx, db);
      s = sicht(db, p.id);
    });
    // setPassword erneuert den Token-Schlüssel: neues Token für dieses Gerät mitgeben
    var u2 = $app.findRecordById('users', auth.id);
    return e.json(200, { ok: true, token: u2.newAuthToken(), daten: s });
  } catch (err) { return antwortFehler(e, err); }
}

function pushAbo(e) {
  try {
    var b = body(e), abo = b.abo || {}, auth = e.auth, s = null;
    var endpoint = String(abo.endpoint || ''), keys = abo.keys || {};
    if (!/^https:\/\//.test(endpoint) || !keys.p256dh || !keys.auth) throw IS_Fehler('Ungültige Anmeldung für Mitteilungen.');
    inTx(function (tx) {
      var db = ladeDb(tx), p = personAusAuth(db, auth);
      db.pushAbos = db.pushAbos.filter(function (x) { return x.endpoint !== endpoint; });
      if (b.aus) { /* nur entfernen */ } else db.pushAbos.push({ personId: p.id, endpoint: endpoint, p256dh: String(keys.p256dh), auth: String(keys.auth), zeit: jetzt() });
      p.push = db.pushAbos.some(function (x) { return x.personId === p.id; });
      speichereDb(tx, db);
      s = sicht(db, p.id);
    });
    return e.json(200, { ok: true, daten: s });
  } catch (err) { return antwortFehler(e, err); }
}

function upload(e) {
  try {
    var dateien = e.findUploadedFiles('datei');
    if (!dateien || !dateien.length) throw IS_Fehler('Bitte eine Datei wählen.');
    var info = e.requestInfo(), b = (info && info.body) || {};
    var auth = e.auth, s = null;
    inTx(function (tx) {
      var db = ladeDb(tx), p = personAusAuth(db, auth);
      if (!IS.istKoord(p)) throw IS_Fehler('Nur für die Koordination.', 403);
      if (!IS.finde(db.material, String(b.id || ''))) throw IS_Fehler('Material nicht gefunden.', 404);
      var aktuell = db;
      dateien.slice(0, 20).forEach(function (f) {
        var rec = new Record(tx.findCollectionByNameOrId('dateien'));
        rec.set('material', String(b.id || ''));
        rec.set('datei', f);
        tx.save(rec);
        var r = IS.ausfuehren(aktuell, 'material.datei', { id: String(b.id || ''), datei: f.originalName, dateiId: rec.id, dateiPfad: rec.getString('datei'), groesse: f.size, notiz: b.notiz },
          { wer: p.id, jetzt: jetzt() });
        aktuell = r.db;
      });
      speichereDb(tx, aktuell);
      s = sicht(aktuell, p.id);
    });
    return e.json(200, { ok: true, daten: s });
  } catch (err) { return antwortFehler(e, err); }
}

// Persönliches App-Manifest: das App-Symbol auf dem Home-Bildschirm startet mit dem persönlichen Link.
// Nötig fürs iPhone, weil installierte Web-Apps dort einen eigenen Speicher haben (sonst wäre man dort nicht angemeldet).
function manifest(e) {
  var t = String(e.request.pathValue('token') || '').replace(/\.webmanifest$/, '');
  if (!/^[A-Za-z0-9]{20,40}$/.test(t)) return e.json(404, { nachricht: 'Nicht gefunden.' });
  e.response.header().set('Content-Type', 'application/manifest+json');
  e.response.header().set('Cache-Control', 'private, no-store');
  return e.string(200, JSON.stringify({
    name: 'InnoSchool Einsatzplanung', short_name: 'InnoSchool', lang: 'de-AT', id: '/', scope: '/', start_url: '/#/k/' + t,
    display: 'standalone', background_color: '#F6F6F4', theme_color: '#0D6970',
    icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }]
  }));
}

/* ---------- Automatik und Versand (jede Minute) ---------- */
function textZuHtml(text, link) {
  var sicher = String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  return '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#14171D;max-width:560px">' + sicher.replace(/\n/g, '<br>') +
    (link ? '<p style="margin:22px 0"><a href="' + link + '" style="background:#0D6970;color:#fff;padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:bold">In der App öffnen</a></p>' : '') +
    '<p style="color:#5E6573;font-size:12px;margin-top:26px">Automatische Nachricht der InnoSchool-Einsatzplanung.</p></div>';
}
function linkFuer(m) { return appUrl() + '/' + (m.terminId ? '#/t/' + m.terminId : m.art === 'honorar' ? '#/honorar' : '#/mitteilungen'); }

function minute() {
  var offen = [];
  try {
    $app.runInTransaction(function (tx) {
      var db = ladeDb(tx);
      var vorher = JSON.stringify(db);
      var r = IS.zeitlauf(db, jetzt());
      db = r.db;
      var smtp = $app.settings().smtp.enabled, pushDienst = !!$os.getenv('PUSH_DIENST');
      db.mitteilungen.forEach(function (m) {
        var p = IS.person(db, m.an);
        if (m.push === 'offen') {
          var abos = db.pushAbos.filter(function (a) { return a.personId === m.an; });
          if (!abos.length || !pushDienst) m.push = 'kein Gerät';
          else { m.push = 'wird gesendet'; offen.push({ art: 'push', id: m.id, abos: abos, titel: m.titel, text: m.text, link: linkFuer(m) }); }
        }
        if (m.mail === 'offen') {
          if (!p || !p.email) m.mail = 'keine Adresse';
          else if (!smtp) m.mail = 'Mail nicht eingerichtet';
          else { m.mail = 'wird gesendet'; offen.push({ art: 'mail', id: m.id, an: p.email, name: p.name, titel: m.titel, text: m.text, link: linkFuer(m) }); }
        }
      });
      if (JSON.stringify(db) !== vorher) speichereDb(tx, db);
    });
  } catch (err) { $app.logger().error('InnoSchool: Automatik fehlgeschlagen', 'fehler', String(err)); return; }
  if (offen.length) versenden(offen);
}

function versenden(liste) {
  var ergebnis = {}, entfernen = [];
  var s = $app.settings();
  liste.forEach(function (x) {
    if (x.art !== 'mail') return;
    try {
      $app.newMailClient().send(new MailerMessage({
        from: { address: s.meta.senderAddress, name: s.meta.senderName || 'InnoSchool' },
        to: [{ address: x.an, name: x.name || '' }],
        subject: 'InnoSchool: ' + x.titel,
        text: x.text + '\n\n' + x.link,
        html: textZuHtml(x.text, x.link)
      }));
      ergebnis[x.id + ':mail'] = 'zugestellt';
    } catch (err) {
      ergebnis[x.id + ':mail'] = 'Fehler';
      $app.logger().warn('InnoSchool: Mail fehlgeschlagen', 'an', x.an, 'fehler', String((err && err.message) || err));
    }
  });
  var push = liste.filter(function (x) { return x.art === 'push'; });
  if (push.length) {
    try {
      var res = $http.send({
        url: $os.getenv('PUSH_DIENST') + '/senden', method: 'POST', timeout: 60,
        headers: { 'content-type': 'application/json', 'x-schluessel': $os.getenv('PUSH_SCHLUESSEL') || '' },
        body: JSON.stringify({ nachrichten: push.map(function (x) { return { id: x.id, titel: x.titel, text: x.text, link: x.link, abos: x.abos.map(function (a) { return { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }; }) }; }) })
      });
      var antwort = res.json || {};
      (antwort.ergebnisse || []).forEach(function (r) { ergebnis[r.id + ':push'] = r.ok ? 'zugestellt' : 'Fehler'; entfernen = entfernen.concat(r.ungueltig || []); });
      if (res.statusCode !== 200) push.forEach(function (x) { ergebnis[x.id + ':push'] = 'Fehler'; });
    } catch (err) {
      push.forEach(function (x) { ergebnis[x.id + ':push'] = 'Fehler'; });
      $app.logger().warn('InnoSchool: Push-Dienst nicht erreichbar', 'fehler', String(err));
    }
  }
  try {
    $app.runInTransaction(function (tx) {
      var db = ladeDb(tx);
      db.mitteilungen.forEach(function (m) {
        if (ergebnis[m.id + ':mail']) m.mail = ergebnis[m.id + ':mail'];
        if (ergebnis[m.id + ':push']) m.push = ergebnis[m.id + ':push'];
      });
      if (entfernen.length) {
        db.pushAbos = db.pushAbos.filter(function (a) { return entfernen.indexOf(a.endpoint) < 0; });
        db.personen.forEach(function (p) { p.push = db.pushAbos.some(function (a) { return a.personId === p.id; }); });
      }
      speichereDb(tx, db);
    });
  } catch (err) { $app.logger().error('InnoSchool: Versandstatus nicht gespeichert', 'fehler', String(err)); }
}

/* ---------- Kommandozeile: Admin anlegen / Passwort setzen ---------- */
function adminKommando(email, pw, name) {
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Bitte eine gültige E-Mail-Adresse angeben.');
  if (String(pw || '').length < 8) throw new Error('Das Passwort braucht mindestens 8 Zeichen.');
  try { $app.findCollectionByNameOrId('daten'); } catch (e) { throw new Error('Die Datenbank ist noch nicht eingerichtet. Bitte zuerst die App starten (sudo bash scripts/install.sh bzw. docker compose up -d).'); }
  var person = null;
  $app.runInTransaction(function (tx) {
    var db = ladeDb(tx);
    var r = IS.adminAnlegen(db, name, email, jetzt());
    r.person.passwortGesetzt = true;
    var u = loginFuer(tx, r.person);
    u.setPassword(pw); tx.save(u);
    speichereDb(tx, r.db);
    person = r.person;
  });
  return person;
}

function einstellungenAusUmgebung() {
  var s = $app.settings(), g = false;
  function setze(obj, k, v) { if (v !== undefined && v !== null && obj[k] !== v) { obj[k] = v; g = true; } }
  if ($os.getenv('APP_URL')) setze(s.meta, 'appURL', $os.getenv('APP_URL'));
  setze(s.meta, 'appName', 'InnoSchool Einsatzplanung');
  if ($os.getenv('MAIL_ABSENDER')) setze(s.meta, 'senderAddress', $os.getenv('MAIL_ABSENDER'));
  setze(s.meta, 'senderName', $os.getenv('MAIL_NAME') || 'InnoSchool');
  var host = $os.getenv('SMTP_HOST');
  if (host) {
    var port = parseInt($os.getenv('SMTP_PORT') || '587', 10);
    setze(s.smtp, 'enabled', true); setze(s.smtp, 'host', host); setze(s.smtp, 'port', port);
    setze(s.smtp, 'username', $os.getenv('SMTP_BENUTZER') || ''); setze(s.smtp, 'tls', port === 465);
    if ($os.getenv('SMTP_PASSWORT') && s.smtp.password !== $os.getenv('SMTP_PASSWORT')) { s.smtp.password = $os.getenv('SMTP_PASSWORT'); g = true; }
  } else setze(s.smtp, 'enabled', false);
  try { setze(s.rateLimits, 'enabled', true); } catch (err) { /* ältere Version */ }
  if (g) $app.save(s);
}

module.exports = {
  status: status, verbinden: verbinden, anmelden: anmelden, erneuern: erneuern, daten: daten, aktion: aktion,
  passwort: passwort, pushAbo: pushAbo, manifest: manifest, upload: upload, minute: minute, adminKommando: adminKommando,
  einstellungenAusUmgebung: einstellungenAusUmgebung
};
