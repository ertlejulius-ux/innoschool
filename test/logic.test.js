'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const L = require('../src/logic.js');

const JETZT = '2026-11-30T08:00:00.000Z'; // Montag, 30.11.2026, 09:00 in Wien
const HEUTE = '2026-11-30';

function ctx(actor, extra) {
  return Object.assign({
    actor,
    jetzt: JETZT,
    neueId: () => crypto.randomBytes(8).toString('hex').slice(0, 15),
    zufall: (n) => crypto.randomBytes(n).toString('base64url').slice(0, n),
    appUrl: 'https://einsatz.example.at',
    demo: true
  }, extra || {});
}
function personNachName(db, name) { return L.werte(db.personen).find((p) => p.name.startsWith(name)); }
function org(db) { return { person: personNachName(db, 'Anna') }; }
function team(db, name) { return { person: personNachName(db, name) }; }
function tun(db, actor, aktion, daten, extra) { return L.ausfuehren(db, aktion, daten, ctx(actor, extra)); }
function neuDb() { return L.demoDaten(HEUTE, ctx(null)); }
function terminAm(db, datum, beginn) { return L.werte(db.termine).find((t) => t.datum === datum && (!beginn || t.beginn === beginn)); }
function tokenAus(link) { return link.split('/#/e/')[1]; }

test('Demo-Daten: Besetzungsstatus wird korrekt abgeleitet', () => {
  const db = neuDb();
  const t1 = terminAm(db, '2026-12-01');
  assert.equal(t1.besetzung, 'voll');
  assert.equal(terminAm(db, '2026-12-02').besetzung, 'teilweise');
  assert.equal(terminAm(db, '2026-12-03', '10:00').besetzung, 'offen');
  assert.equal(terminAm(db, '2026-12-04').besetzung, 'nicht_ausgeschrieben');
  assert.equal(terminAm(db, '2026-12-11').besetzung, 'abgesagt');
  // Zuteilung zählt nicht als besetzt
  const t7 = terminAm(db, '2026-12-10');
  assert.equal(t7.bestaetigt, 0);
  assert.equal(t7.besetzung, 'offen');
});

test('Feiertage Österreich', () => {
  const f = L.feiertage(2026);
  assert.equal(f['2026-12-08'], 'Mariä Empfängnis');
  assert.equal(f['2026-04-06'], 'Ostermontag');
  assert.equal(f['2026-06-04'], 'Fronleichnam');
  assert.equal(L.fmtDatum('2026-12-03', 'kurz'), 'Do 03.12.');
  assert.equal(L.fmtDatum('2026-12-03', 'lang'), 'Donnerstag, 03.12.2026');
});

test('Direkte Zuteilung: Person muss zusagen, erst dann besetzt', () => {
  const db = neuDb();
  const t = terminAm(db, '2026-12-04'); // braucht 1 Person
  const lea = personNachName(db, 'Lea');
  const r = tun(db, org(db), 'einsatz.zuteilen', { termin: t.id, personen: [lea.id] });
  const e = L.einsatzVon(db, t.id, lea.id);
  assert.equal(e.status, 'zugeteilt');
  assert.equal(db.termine[t.id].besetzung, 'offen');
  assert.equal(r.effekte.filter((x) => x.typ === 'mail').length, 1, 'Zuteilungsmail wird gesendet');
  // Organisation kann nicht ohne Zusage bestätigen
  assert.throws(() => tun(db, org(db), 'einsatz.status', { id: e.id, status: 'bestaetigt' }), { code: 'zusage_fehlt' });
  // Person sagt über ihren persönlichen Link zu
  const token = tokenAus(r.ergebnis.nachrichten[0].link);
  const ansicht = L.einladungAnsicht(db, token, ctx(null));
  assert.equal(ansicht.art, 'zuteilung');
  assert.equal(ansicht.termine[0].meinStatus, 'zugeteilt');
  const actor = L.actorAusEinladung(db, token, JETZT);
  tun(db, actor, 'team.antwort', { termin: t.id, antwort: 'ja' });
  assert.equal(L.einsatzVon(db, t.id, lea.id).status, 'bestaetigt');
  assert.equal(db.termine[t.id].besetzung, 'voll');
});

test('Zuteilung: Organisation kann mündliche Zusage eintragen', () => {
  const db = neuDb();
  const t7 = terminAm(db, '2026-12-10');
  const mira = personNachName(db, 'Mira');
  const e = L.einsatzVon(db, t7.id, mira.id);
  tun(db, org(db), 'einsatz.status', { id: e.id, status: 'bestaetigt', zusageErhalten: true });
  assert.equal(db.einsaetze[e.id].status, 'bestaetigt');
  assert.equal(db.termine[t7.id].besetzung, 'teilweise');
});

test('Zuteilung: Absage durch die Person', () => {
  const db = neuDb();
  const t = terminAm(db, '2026-12-04');
  const jonas = personNachName(db, 'Jonas');
  tun(db, org(db), 'einsatz.zuteilen', { termin: t.id, personen: [jonas.id] });
  tun(db, team(db, 'Jonas'), 'team.antwort', { termin: t.id, antwort: 'nein', kommentar: 'Bin krank' });
  const e = L.einsatzVon(db, t.id, jonas.id);
  assert.equal(e.status, 'kann_nicht');
  assert.equal(e.kommentar, 'Bin krank');
});

test('Überbesetzung wird verhindert', () => {
  const db = neuDb();
  const t = terminAm(db, '2026-12-03', '10:00'); // 2 benötigt, Lea + Jonas interessiert
  const lea = personNachName(db, 'Lea');
  const mira = personNachName(db, 'Mira');
  // Mira meldet Interesse
  tun(db, team(db, 'Mira'), 'team.antwort', { termin: t.id, antwort: 'ja' });
  tun(db, org(db), 'einsatz.status', { id: L.einsatzVon(db, t.id, lea.id).id, status: 'bestaetigt' });
  tun(db, org(db), 'einsatz.status', { id: L.einsatzVon(db, t.id, mira.id).id, status: 'bestaetigt' });
  assert.equal(db.termine[t.id].besetzung, 'voll');
  const jonas = personNachName(db, 'Jonas');
  // Jonas hätte ohnehin einen Konflikt; Prüfung "voll" kommt zuerst
  assert.throws(() => tun(db, org(db), 'einsatz.status', { id: L.einsatzVon(db, t.id, jonas.id).id, status: 'bestaetigt' }), { code: 'voll' });
  // Neue Interessensmeldung bei vollem Termin wird abgelehnt
  const tobias = personNachName(db, 'Tobias');
  assert.throws(() => tun(db, team(db, 'Tobias'), 'team.antwort', { termin: t.id, antwort: 'ja' }), { code: 'voll' });
  assert.equal(L.einsatzVon(db, t.id, tobias.id).status, 'eingeladen');
});

test('Doppelbuchung wird verhindert', () => {
  const db = neuDb();
  const t = terminAm(db, '2026-12-03', '10:00');
  const jonas = personNachName(db, 'Jonas'); // bestätigt 11:30–14:30 HTL
  const e = L.einsatzVon(db, t.id, jonas.id);
  assert.throws(() => tun(db, org(db), 'einsatz.status', { id: e.id, status: 'bestaetigt' }), (err) => {
    assert.equal(err.code, 'konflikt');
    assert.match(err.message, /HTL Am Kanal/);
    return true;
  });
  assert.equal(db.einsaetze[e.id].status, 'interessiert');
});

test('Nachträgliche Zeitänderung: Konflikt sichtbar, Benachrichtigungen vorgemerkt', () => {
  const db = neuDb();
  const t = terminAm(db, '2026-12-01'); // Lea + Felix bestätigt
  const r = tun(db, org(db), 'termin.speichern', { id: t.id, version: t.version, beginn: '09:00', ende: '12:00' });
  assert.equal(r.ergebnis.vorgemerkt, 2);
  const vorgemerkt = L.werte(db.nachrichten).filter((n) => n.termin === t.id && n.status === 'vorgemerkt' && n.anlass === 'aenderung');
  assert.equal(vorgemerkt.length, 2);
  assert.match(vorgemerkt[0].text, /Beginn: 09:00/);
  // Felix ist am 02.12. bestätigt – keine Überschneidung. Jetzt auf 02.12. 10:00 verschieben:
  const r2 = tun(db, org(db), 'termin.speichern', { id: t.id, version: db.termine[t.id].version, datum: '2026-12-02', beginn: '10:00', ende: '12:00' });
  assert.ok(r2.ergebnis.konflikte.length >= 1, 'Konflikt wird gemeldet');
  assert.ok(L.alleKonflikte(db).length >= 1);
});

test('Gleichzeitige Bearbeitung: veraltete Version wird abgelehnt', () => {
  const db = neuDb();
  const t = terminAm(db, '2026-12-04');
  tun(db, org(db), 'termin.speichern', { id: t.id, version: 1, hinweise: 'Neu von Anna' });
  const markus = { person: personNachName(db, 'Markus') };
  assert.throws(() => tun(db, markus, 'termin.speichern', { id: t.id, version: 1, hinweise: 'Neu von Markus' }), { code: 'veraltet' });
  assert.equal(db.termine[t.id].hinweise, 'Neu von Anna');
});

test('Ausschreibung: persönliche Links, Interesse, keine Rohtoken in der Datenbank', () => {
  const db = neuDb();
  const t4 = terminAm(db, '2026-12-04');
  const t14 = terminAm(db, '2026-12-14');
  const lea = personNachName(db, 'Lea');
  const tobias = personNachName(db, 'Tobias');
  const r = tun(db, org(db), 'ausschreibung.erstellen', { termine: [t4.id, t14.id], personen: [lea.id, tobias.id], frist: '2026-12-02' });
  const nach = r.ergebnis.nachrichten;
  assert.equal(nach.length, 2);
  const nLea = nach.find((n) => n.person === lea.id);
  const nTobias = nach.find((n) => n.person === tobias.id);
  assert.equal(nLea.kanal, 'email');
  assert.equal(nTobias.kanal, 'whatsapp');
  assert.match(nTobias.waLink, /^https:\/\/wa\.me\/436601000006\?text=/);
  assert.match(nLea.text, /bis Mi 02\.12\./);
  assert.equal(r.effekte.filter((e) => e.typ === 'mail').length, 1, 'nur E-Mail wird automatisch versendet');
  assert.equal(db.termine[t4.id].besetzung, 'offen');
  const token = tokenAus(nLea.link);
  assert.ok(!JSON.stringify(db).includes(token), 'Rohtoken darf nicht gespeichert sein');
  const ansicht = L.einladungAnsicht(db, token, ctx(null));
  assert.equal(ansicht.vorname, 'Lea');
  assert.equal(ansicht.termine.length, 2);
  assert.equal(ansicht.termine[0].kontakt, undefined, 'keine Schulkontakte im Link');
  const actor = L.actorAusEinladung(db, token, JETZT);
  tun(db, actor, 'team.antwort', { termin: t4.id, antwort: 'ja', kommentar: 'Gerne' });
  assert.equal(L.einsatzVon(db, t4.id, lea.id).status, 'interessiert');
  // Link erlaubt keine fremden Termine
  const t1 = terminAm(db, '2026-12-01');
  assert.throws(() => tun(db, actor, 'team.antwort', { termin: t1.id, antwort: 'nein' }), { code: 'verboten' });
  // ungültiger Link
  assert.throws(() => L.einladungAnsicht(db, 'x'.repeat(32), ctx(null)), { code: 'link_ungueltig' });
});

test('Ausschreibung im Modus „sofort verbindlich“: wer zuerst kommt', () => {
  const db = neuDb();
  const t4 = terminAm(db, '2026-12-04'); // 1 Platz
  const lea = personNachName(db, 'Lea');
  const mira = personNachName(db, 'Mira');
  tun(db, org(db), 'ausschreibung.erstellen', { termine: [t4.id], personen: [lea.id, mira.id], modus: 'sofort' });
  tun(db, team(db, 'Mira'), 'team.antwort', { termin: t4.id, antwort: 'ja' });
  assert.equal(L.einsatzVon(db, t4.id, mira.id).status, 'bestaetigt');
  assert.throws(() => tun(db, team(db, 'Lea'), 'team.antwort', { termin: t4.id, antwort: 'ja' }), { code: 'voll' });
});

test('Rückzug eines bestätigten Einsatzes informiert die verantwortliche Person', () => {
  const db = neuDb();
  const t1 = terminAm(db, '2026-12-01');
  const r = tun(db, team(db, 'Lea'), 'team.antwort', { termin: t1.id, antwort: 'nein' });
  assert.equal(db.termine[t1.id].besetzung, 'teilweise');
  const mail = r.effekte.find((e) => e.typ === 'mail');
  assert.equal(mail.an, 'anna@innoschool.example');
  assert.match(mail.betreff, /Rückzug/);
});

test('Nachricht mit {link} bekommt beim Senden einen frischen Link', () => {
  const db = neuDb();
  const t4 = terminAm(db, '2026-12-04');
  const lea = personNachName(db, 'Lea');
  const r = tun(db, org(db), 'ausschreibung.erstellen', { termine: [t4.id], personen: [lea.id], senden: false });
  const nid = r.ergebnis.nachrichten[0].nachricht;
  assert.equal(db.nachrichten[nid].status, 'vorgemerkt');
  assert.ok(db.nachrichten[nid].text.includes('{link}'));
  const r2 = tun(db, org(db), 'nachricht.senden', { ids: [nid] });
  const mail = r2.effekte.find((e) => e.typ === 'mail');
  assert.match(mail.text, /https:\/\/einsatz\.example\.at\/#\/e\/[\w-]{32}/);
  // Server meldet Ergebnis
  tun(db, { system: true }, 'system.mailErgebnis', { nachricht: nid, ok: true });
  assert.equal(db.nachrichten[nid].status, 'gesendet');
});

test('Rechte: Team darf keine Organisationsaktionen', () => {
  const db = neuDb();
  const t4 = terminAm(db, '2026-12-04');
  assert.throws(() => tun(db, team(db, 'Lea'), 'termin.speichern', { id: t4.id, hinweise: 'x' }), { code: 'verboten' });
  assert.throws(() => tun(db, team(db, 'Lea'), 'einsatz.zuteilen', { termin: t4.id, personen: [] }), { code: 'verboten' });
  assert.throws(() => tun(db, team(db, 'Lea'), 'system.mailErgebnis', { nachricht: 'x', ok: true }), { code: 'verboten' });
});

test('Team-Sicht: nur eigene Daten, Kontakte nur bei bestätigten Einsätzen', () => {
  const db = neuDb();
  const z = L.zustand(db, team(db, 'Lea'), { jetzt: JETZT });
  assert.equal(z.rolle, 'team');
  assert.equal(Object.keys(z.personen).length, 1);
  const t1 = terminAm(db, '2026-12-01');
  const t3 = terminAm(db, '2026-12-03', '10:00');
  assert.ok(z.termine[t1.id].kontakt, 'bestätigt: Kontakt sichtbar');
  assert.deepEqual(z.termine[t1.id].kollegen, ['Felix']);
  assert.equal(z.termine[t3.id].kontakt, undefined, 'nur interessiert: kein Kontakt');
  assert.ok(!JSON.stringify(z).includes('Interne Kalkulation'), 'interne Materialien unsichtbar');
  assert.ok(!JSON.stringify(z).includes('notizIntern'));
  assert.ok(Object.keys(z.aufgaben).length === 1);
  // Organisation sieht keine Token-Hashes
  const o = L.zustand(db, org(db), { jetzt: JETZT });
  assert.ok(!JSON.stringify(o).includes('tokenHash'));
  assert.ok(!JSON.stringify(o).includes('icsToken'));
});

test('Neuer Termin mit Reihe, Absage und Löschen', () => {
  const db = neuDb();
  const schule = L.werte(db.schulen)[0];
  const format = L.werte(db.formate)[0];
  const r = tun(db, org(db), 'termin.speichern', {
    schule: schule.id, format: format.id, datum: '2027-01-12', beginn: '08:00', ende: '11:20', benoetigt: 2, klasse: '6A',
    weitere: [{ datum: '2027-01-19', klasse: '6B' }]
  });
  assert.equal(r.ergebnis.ids.length, 2);
  const zweiter = db.termine[r.ergebnis.ids[1]];
  assert.equal(zweiter.klasse, '6B');
  assert.equal(zweiter.beginn, '08:00');
  assert.equal(zweiter.buchung, db.termine[r.ergebnis.id].buchung);
  assert.equal(zweiter.ort, schule.adresse);
  assert.throws(() => tun(db, org(db), 'termin.speichern', { schule: schule.id, format: format.id, datum: '2027-01-12', beginn: '11:00', ende: '10:00', benoetigt: 1 }), { code: 'ungueltig' });
  tun(db, org(db), 'termin.absagen', { id: zweiter.id, grund: 'Schulausflug' });
  assert.equal(db.termine[zweiter.id].besetzung, 'abgesagt');
  tun(db, org(db), 'termin.loeschen', { id: zweiter.id });
  assert.equal(db.termine[zweiter.id], undefined);
});

test('Absage merkt Benachrichtigungen für Betroffene vor', () => {
  const db = neuDb();
  const t3 = terminAm(db, '2026-12-03', '10:00');
  const r = tun(db, org(db), 'termin.absagen', { id: t3.id, grund: 'Klasse auf Skikurs' });
  // Lea, Jonas interessiert; Mira, Tobias eingeladen; Sara kann nicht -> 4
  assert.equal(r.ergebnis.vorgemerkt, 4);
  assert.equal(r.effekte.length, 0, 'nichts wird ohne Prüfung gesendet');
});

test('Personen: doppelte E-Mail und letzte Organisationsperson', () => {
  const db = neuDb();
  assert.throws(() => tun(db, org(db), 'person.speichern', { name: 'Test', email: 'lea@innoschool.example' }), { code: 'doppelt' });
  const r = tun(db, org(db), 'person.speichern', { name: 'Neu Person', email: 'neu@example.at', rolle: 'team' });
  assert.equal(r.effekte[0].typ, 'login.anlegen');
  const markus = personNachName(db, 'Markus');
  tun(db, org(db), 'person.speichern', Object.assign({}, markus, { rolle: 'team' }));
  const anna = personNachName(db, 'Anna');
  assert.throws(() => tun(db, org(db), 'person.speichern', Object.assign({}, anna, { aktiv: false })), { code: 'letzte_org' });
});

test('Tägliche Erinnerungen werden nur einmal verschickt', () => {
  const db = neuDb();
  const r1 = L.taeglich(db, ctx({ system: true }));
  // Einsätze am 01.12. und 02.12. (2 Tage) → Lea, Felix (01.12.), Felix (02.12.)
  assert.equal(r1.ergebnis.erinnert, 3);
  assert.equal(r1.ergebnis.sammelmails, 2, 'Sammelmail an beide Organisationspersonen');
  const sammel = r1.effekte.find((e) => /brauchen noch Personen/.test(e.betreff));
  assert.match(sammel.text, /– 1\/2/);
  const r2 = L.taeglich(db, ctx({ system: true }));
  assert.equal(r2.ergebnis.erinnert, 0);
});

test('Kalender-Abo enthält bestätigte Einsätze', () => {
  const db = neuDb();
  const lea = personNachName(db, 'Lea');
  const ics = L.icsFuer(db, lea.id, JETZT);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, 3);
  assert.match(ics, /DTSTART;TZID=Europe\/Vienna:20261201T080000/);
  assert.equal(L.personNachIcsToken(db, lea.icsToken).id, lea.id);
});

test('Projekte, Aufgaben und Materialien', () => {
  const db = neuDb();
  const pr = L.werte(db.projekte)[0];
  const lea = personNachName(db, 'Lea');
  const a = L.werte(db.aufgaben).find((x) => x.zustaendig === lea.id);
  tun(db, team(db, 'Lea'), 'aufgabe.erledigt', { id: a.id, erledigt: true });
  assert.equal(db.aufgaben[a.id].erledigt, true);
  const fremde = L.werte(db.aufgaben).find((x) => x.zustaendig !== lea.id);
  assert.throws(() => tun(db, team(db, 'Lea'), 'aufgabe.erledigt', { id: fremde.id, erledigt: true }), { code: 'verboten' });
  tun(db, org(db), 'projekt.speichern', { id: pr.id, status: 'pausiert' });
  assert.equal(db.projekte[pr.id].status, 'pausiert');
  const r = tun(db, org(db), 'material.speichern', { titel: 'Neues Arbeitsblatt', team: false, formate: [L.werte(db.formate)[0].id] });
  assert.ok(L.werte(db.formate)[0].materialien.includes(r.ergebnis.id));
  const r2 = tun(db, org(db), 'material.speichern', { id: r.ergebnis.id, titel: 'Neues Arbeitsblatt', team: true });
  assert.deepEqual(r2.effekte, [{ typ: 'dateien.freigabe', material: r.ergebnis.id, team: true }]);
  tun(db, org(db), 'datei.hinzufuegen', { material: r.ergebnis.id, name: 'a.pdf', dataUrl: 'data:,x' });
  tun(db, org(db), 'datei.hinzufuegen', { material: r.ergebnis.id, name: 'b.pdf', dataUrl: 'data:,y' });
  assert.equal(L.aktuelleDatei(db, r.ergebnis.id).name, 'b.pdf');
  assert.equal(L.aktuelleDatei(db, r.ergebnis.id).version, 2);
});

test('Ersteinrichtung nur einmal möglich', () => {
  const db = L.leereDb();
  L.ersteinrichtung(db, { name: 'Anna Berger', email: 'Anna@Example.at' }, ctx(null));
  assert.equal(L.werte(db.personen)[0].email, 'anna@example.at');
  assert.throws(() => L.ersteinrichtung(db, { name: 'X', email: 'x@example.at' }, ctx(null)), { code: 'schon_eingerichtet' });
});

test('Sicherheit: Aktionsnamen wie constructor liefern keine internen Daten', () => {
  const db = neuDb();
  const lea = team(db, 'Lea');
  ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf', 'system.mailErgebnis'].forEach((name) => {
    assert.throws(() => tun(db, lea, name, {}), (e) => e.istFehler === true, name);
  });
});

test('Sicherheit: Objekt-Namen als Kennung oder Wert werden abgelehnt', () => {
  const db = neuDb();
  const t = terminAm(db, '2026-12-03', '10:00');
  const lea = team(db, 'Lea');
  assert.throws(() => tun(db, lea, 'team.antwort', { termin: 'constructor', antwort: 'ja' }), (e) => e.code === 'ungueltig');
  assert.throws(() => tun(db, org(db), 'termin.speichern', { id: '__proto__', version: 1 }), (e) => e.code === 'ungueltig');
  const roh = JSON.parse('{"termin":"' + t.id + '","antwort":"ja","__proto__":{"x":1}}');
  assert.throws(() => tun(db, lea, 'team.antwort', roh), (e) => e.code === 'ungueltig');
  assert.equal({}.x, undefined, 'kein Prototype-Pollution');
});

test('Termin: nicht existierende Kalendertage werden abgelehnt, Reihen sind begrenzt', () => {
  const db = neuDb();
  const basis = terminAm(db, '2026-12-04');
  const schule = L.werte(db.schulen)[0];
  const felder = { schule: schule.id, format: basis.format, datum: '2026-12-15', beginn: '09:00', ende: '11:00', benoetigt: 2 };
  assert.throws(() => tun(db, org(db), 'termin.speichern', Object.assign({}, felder, { datum: '2026-02-31' })), (e) => e.code === 'pflicht');
  assert.throws(() => tun(db, org(db), 'termin.speichern', Object.assign({}, felder, { datum: '2026-13-01' })), (e) => e.code === 'pflicht');
  const viele = []; for (let i = 0; i < 61; i++) viele.push({ datum: '2027-01-05' });
  assert.throws(() => tun(db, org(db), 'termin.speichern', Object.assign({}, felder, { weitere: viele })), (e) => e.code === 'ungueltig');
  assert.throws(() => tun(db, org(db), 'termin.speichern', Object.assign({}, felder, { weitere: [null] })), (e) => e.code === 'ungueltig');
  assert.ok(tun(db, org(db), 'termin.speichern', felder).ergebnis.id);
});

test('Tägliche Automatik entfernt Protokoll und Nachrichten nach 400 Tagen', () => {
  const db = neuDb();
  db.protokoll.alt1 = { id: 'alt1', zeit: '2025-01-01T10:00:00.000Z', aktion: 'x', objekt: 'x', text: '' };
  db.protokoll.neu1 = { id: 'neu1', zeit: '2026-11-01T10:00:00.000Z', aktion: 'x', objekt: 'x', text: '' };
  db.nachrichten.alt2 = { id: 'alt2', erstellt: '2025-01-01T10:00:00.000Z', status: 'gesendet', person: '', termine: [] };
  const r = L.taeglich(db, ctx({ system: true }));
  assert.ok(!db.protokoll.alt1 && db.protokoll.neu1);
  assert.ok(!db.nachrichten.alt2);
  assert.ok(r.aenderungen.some((a) => a.typ === 'protokoll' && a.id === 'alt1' && a.op === 'del'));
});
