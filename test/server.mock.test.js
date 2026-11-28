'use strict';
// Spielt die PocketBase-Hooks mit einer nachgebauten Laufzeit durch (ohne echtes PocketBase).
// Prüft Routen, Transaktionen, Mailversand und Rechte-Glue auf Programmierfehler.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');

const HOOKS = path.join(__dirname, '..', 'server', 'pb_hooks');

function aufbauen() {
  let store = { eintraege: new Map(), dateien: new Map(), users: new Map() };
  const gesendet = [];
  class Record {
    constructor(coll) { this._c = coll ? coll.name : ''; this._d = {}; this.id = ''; }
    set(k, v) { if (k === 'id') this.id = v; this._d[k] = v; }
    get(k) { return this._d[k]; }
    getString(k) { return this._d[k] === undefined || this._d[k] === null ? '' : String(this._d[k]); }
    getInt(k) { return parseInt(this._d[k], 10) || 0; }
    getBool(k) { return !!this._d[k]; }
    email() { return this._d.email || ''; }
    setEmail(e) { this._d.email = e; }
    setPassword(p) { this._d.password = p; }
    setVerified(v) { this._d.verified = v; }
  }
  function klonen(s) {
    const n = {};
    for (const k of Object.keys(s)) { n[k] = new Map(); for (const [id, r] of s[k]) { const c = new Record({ name: r._c }); c.id = r.id; c._d = JSON.parse(JSON.stringify(r._d)); n[k].set(id, c); } }
    return n;
  }
  const app = {
    findAllRecords: (n) => Array.from(store[n].values()),
    findRecordById: (n, id) => { const r = store[n].get(id); if (!r) throw new Error('sql: no rows'); return r; },
    findCollectionByNameOrId: (n) => ({ name: n }),
    findAuthRecordByEmail: (n, email) => { const r = Array.from(store.users.values()).find((u) => u.email() === email); if (!r) throw new Error('not found'); return r; },
    findRecordsByFilter: (n, filter, sort, lim, off, params) => Array.from(store[n].values()).filter((r) => r.getString('material') === params.m),
    save: (r) => {
      if (!r.id) r.id = crypto.randomBytes(8).toString('hex').slice(0, 15);
      if (r._c === 'eintraege') assert.match(r.id, /^[a-z0-9]{15}$/, 'PocketBase-IDs müssen 15 Zeichen a–z/0–9 haben: ' + r.id);
      store[r._c].set(r.id, r);
    },
    delete: (r) => { store[r._c].delete(r.id); },
    runInTransaction: (fn) => { const sicherung = klonen(store); try { fn(app); } catch (e) { store = sicherung; throw e; } },
    settings: () => ({ meta: { senderAddress: 'noreply@innoschool.example', senderName: 'InnoSchool', appURL: 'https://einsatz.example.at' }, smtp: {} }),
    newMailClient: () => ({ send: (m) => gesendet.push(m) }),
    logger: () => ({ info() {}, warn() {}, error(...a) { console.log('LOG-ERROR', ...a); } }),
    save_settings: null
  };
  const routen = {};
  const g = global;
  g.__hooks = HOOKS;
  g.$app = app;
  g.Record = Record;
  g.MailerMessage = class { constructor(o) { Object.assign(this, o); } };
  g.$security = { randomStringWithAlphabet: (n, a) => { const b = crypto.randomBytes(n); let s = ''; for (let i = 0; i < n; i++) s += a[b[i] % a.length]; return s; } };
  g.$os = { getenv: (k) => (k === 'SETUP_CODE' ? 'testcode' : '') };
  g.$apis = { requireAuth: () => 'auth' };
  g.routerAdd = (m, p, h, mw) => { routen[m + ' ' + p] = { h, auth: mw === 'auth' }; };
  g.cronAdd = (id, expr, h) => { routen['CRON ' + id] = { h }; };
  g.onBootstrap = (h) => { routen.BOOT = { h }; };
  for (const k of Object.keys(require.cache)) if (k.includes('pb_hooks')) delete require.cache[k];
  require(path.join(HOOKS, 'innoschool.pb.js'));
  function aufruf(methode, pfad, opts) {
    opts = opts || {};
    const eintrag = Object.entries(routen).find(([k]) => {
      const [m, p] = k.split(' ');
      if (m !== methode) return false;
      const re = new RegExp('^' + p.replace(/\{(\w+)\}/g, '(?<$1>[^/]+)') + '$');
      return re.test(pfad);
    });
    assert.ok(eintrag, 'Route fehlt: ' + methode + ' ' + pfad);
    const [k, r] = eintrag;
    const re = new RegExp('^' + k.split(' ')[1].replace(/\{(\w+)\}/g, '(?<$1>[^/]+)') + '$');
    const params = (pfad.match(re).groups) || {};
    let auth = null;
    if (opts.als) auth = Array.from(store.users.values()).find((u) => u.email() === opts.als);
    if (r.auth && !auth) return { status: 401, data: {} };
    const ev = {
      auth,
      request: { pathValue: (n) => params[n] },
      requestInfo: () => ({ body: opts.body || {} }),
      response: { header: () => ({ set() {} }) },
      json: (status, data) => ({ status, data: JSON.parse(JSON.stringify(data)) }),
      blob: (status, typ, b) => ({ status, typ, data: b })
    };
    return r.h(ev);
  }
  return { aufruf, routen, gesendet, store: () => store };
}

test('Server-Hooks: Einrichtung, Ausschreibung, Link-Antwort, Bestätigung, Kalender, Automatik', () => {
  const S = aufbauen();
  S.routen.BOOT.h({ next() {} });
  let r = S.aufruf('GET', '/api/is/status');
  assert.equal(r.data.app, 'innoschool');
  assert.equal(r.data.einrichtungNoetig, true);
  assert.equal(S.aufruf('POST', '/api/is/setup', { body: { name: 'Anna Berger', email: 'anna@example.at', passwort: 'langes-passwort', code: 'falsch' } }).status, 403);
  assert.equal(S.aufruf('POST', '/api/is/setup', { body: { name: 'Anna Berger', email: 'anna@example.at', passwort: 'langes-passwort' } }).status, 403);
  r = S.aufruf('POST', '/api/is/setup', { body: { name: 'Anna Berger', email: 'anna@example.at', passwort: 'kurz', code: 'testcode' } });
  assert.equal(r.status, 400);
  r = S.aufruf('POST', '/api/is/setup', { body: { name: 'Anna Berger', email: 'anna@example.at', passwort: 'langes-passwort', appUrl: 'https://einsatz.example.at', code: 'testcode' } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(S.aufruf('POST', '/api/is/setup', { body: { name: 'X', email: 'x@example.at', passwort: 'langes-passwort', code: 'testcode' } }).status, 409);
  assert.equal(S.aufruf('GET', '/api/is/state').status, 401);
  r = S.aufruf('GET', '/api/is/state', { als: 'anna@example.at' });
  assert.equal(r.status, 200);
  assert.equal(r.data.rolle, 'organisation');
  const format = Object.values(r.data.formate)[0];
  const akt = (aktion, daten, als) => S.aufruf('POST', '/api/is/action', { als: als || 'anna@example.at', body: { aktion, daten } });
  r = akt('schule.speichern', { name: 'BG Lindenhof', adresse: 'Lindenhofstraße 3, 8010 Graz' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const schule = r.data.ergebnis.id;
  r = akt('person.speichern', { name: 'Lea Wagner', email: 'lea@example.at', rolle: 'team' });
  const lea = r.data.ergebnis.id;
  assert.ok(Array.from(S.store().users.values()).some((u) => u.email() === 'lea@example.at' && u.get('rolle') === 'team'), 'Login für Lea angelegt');
  r = akt('person.speichern', { name: 'Jonas Gruber', email: 'jonas@example.at', rolle: 'team' });
  const jonas = r.data.ergebnis.id;
  r = akt('termin.speichern', { schule, format: format.id, datum: '2099-03-12', beginn: '08:00', ende: '11:20', benoetigt: 1 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const termin = r.data.ergebnis.id;
  // Team darf keine Organisationsaktion
  assert.equal(akt('termin.speichern', { id: termin, hinweise: 'x' }, 'lea@example.at').status, 403);
  assert.equal(akt('system.mailErgebnis', { nachricht: 'x', ok: true }).status, 403);
  // Ausschreibung → Mails
  r = akt('ausschreibung.erstellen', { termine: [termin], personen: [lea, jonas] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(S.gesendet.length, 2);
  assert.equal(S.gesendet[0].from.address, 'noreply@innoschool.example');
  assert.match(S.gesendet[0].html, /<a href="https:\/\/einsatz\.example\.at\/#\/e\//);
  const linkLea = r.data.ergebnis.nachrichten.find((n) => n.person === lea).link;
  const token = linkLea.split('/#/e/')[1];
  r = S.aufruf('GET', '/api/is/state', { als: 'anna@example.at' });
  assert.ok(Object.values(r.data.nachrichten).every((n) => n.status === 'gesendet'), 'Mailstatus gespeichert');
  // Link-Ansicht und Antwort ohne Anmeldung
  r = S.aufruf('GET', '/api/is/einladung/' + token);
  assert.equal(r.status, 200);
  assert.equal(r.data.vorname, 'Lea');
  assert.equal(S.aufruf('GET', '/api/is/einladung/' + 'x'.repeat(32)).status, 404);
  assert.equal(S.aufruf('POST', '/api/is/einladung/' + token, { body: { aktion: 'termin.speichern', daten: {} } }).status, 403);
  r = S.aufruf('POST', '/api/is/einladung/' + token, { body: { aktion: 'team.antwort', daten: { termin, antwort: 'ja' } } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.ergebnis.status, 'interessiert');
  // Jonas meldet sich auch
  r = akt('team.antwort', { termin, antwort: 'ja' }, 'jonas@example.at');
  assert.equal(r.data.ergebnis.status, 'interessiert');
  // Bestätigen: nur 1 Platz
  r = S.aufruf('GET', '/api/is/state', { als: 'anna@example.at' });
  const eLea = Object.values(r.data.einsaetze).find((e) => e.person === lea);
  const eJonas = Object.values(r.data.einsaetze).find((e) => e.person === jonas);
  assert.equal(akt('einsatz.status', { id: eLea.id, status: 'bestaetigt', benachrichtigen: true }).status, 200);
  r = akt('einsatz.status', { id: eJonas.id, status: 'bestaetigt' });
  assert.equal(r.status, 400);
  assert.equal(r.data.code, 'voll');
  // Team-Sicht ohne fremde Daten
  r = S.aufruf('GET', '/api/is/state', { als: 'lea@example.at' });
  assert.equal(r.data.rolle, 'team');
  assert.equal(Object.keys(r.data.personen).length, 1);
  // Kalender-Abo
  const ics = S.aufruf('GET', '/api/is/kalender/' + r.data.meinIcsToken + '.ics');
  assert.equal(ics.status, 200);
  assert.match(ics.data, /BEGIN:VEVENT/);
  assert.equal(S.aufruf('GET', '/api/is/kalender/falsch1234567890abc.ics').status, 404);
  // Veraltete Version
  r = S.aufruf('GET', '/api/is/state', { als: 'anna@example.at' });
  const v = r.data.termine[termin].version;
  assert.equal(akt('termin.speichern', { id: termin, version: v, hinweise: 'A' }).status, 200);
  assert.equal(akt('termin.speichern', { id: termin, version: v, hinweise: 'B' }).status, 409);
  // Person deaktivieren sperrt den Zugang
  const leaP = r.data.personen[lea];
  assert.equal(akt('person.speichern', Object.assign({}, leaP, { aktiv: false })).status, 200);
  assert.equal(S.aufruf('GET', '/api/is/state', { als: 'lea@example.at' }).status, 403);
  // Tägliche Automatik läuft ohne Fehler
  S.routen['CRON innoschool_taeglich'].h();
  // Einstellungen-ID ist PocketBase-tauglich
  assert.ok(S.store().eintraege.has('einstellungen01'));
});

test('Server-Hooks: Fehler in der Logik schreibt nichts', () => {
  const S = aufbauen();
  S.aufruf('POST', '/api/is/setup', { body: { name: 'Anna', email: 'anna@example.at', passwort: 'langes-passwort', code: 'testcode' } });
  const vorher = S.store().eintraege.size;
  const r = S.aufruf('POST', '/api/is/action', { als: 'anna@example.at', body: { aktion: 'termin.speichern', daten: { schule: 'gibtsnicht' } } });
  assert.equal(r.status, 400);
  assert.equal(S.store().eintraege.size, vorher);
});
