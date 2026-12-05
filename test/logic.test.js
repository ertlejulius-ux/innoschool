const test = require('node:test');
const assert = require('node:assert');
const IS = require('../src/logic.js');

const H = IS.STUNDE, D = IS.TAG;
function basis() {
  let db = IS.neueDb();
  db.personen = [
    { id: 'flo', name: 'Florian', rolle: 'koordination', vorrecht: true, aktiv: true, token: 'a', email: 'f@x.at' },
    { id: 'ele', name: 'Elena', rolle: 'koordination', vorrecht: true, aktiv: true, token: 'b' },
    { id: 'jul', name: 'Julius', rolle: 'admin', vorrecht: false, aktiv: true, token: 'c' },
    { id: 'lis', name: 'Lisa', rolle: 'team', aktiv: true, token: 'd' },
    { id: 'max', name: 'Max', rolle: 'team', aktiv: true, token: 'e' },
  ];
  return db;
}
const jetzt0 = new Date(2027, 0, 4, 9, 0).getTime(); // Mo 4.1.2027 9:00
function run(db, wer, aktion, d, jetzt) { return IS.ausfuehren(db, aktion, d, { wer, jetzt: jetzt || jetzt0 }); }
function neuerTermin(db, extra) {
  const r = run(db, 'flo', 'termin.speichern', Object.assign({ datum: '2027-01-20', beginn: '09:00', ende: '12:00', bedarf: 2, workshopText: 'KI', schuleText: 'MS Test', auto: 'fh' }, extra));
  return { db: r.db, id: r.ergebnis.id };
}

test('Vorrecht: in den ersten 48 h nur Koordination, danach alle', () => {
  let { db, id } = neuerTermin(basis());
  assert.throws(() => run(db, 'lis', 'termin.zusagen', { id }), /Vorrecht/);
  assert.throws(() => run(db, 'jul', 'termin.zusagen', { id }), /Vorrecht/);
  db = run(db, 'ele', 'termin.zusagen', { id }).db;
  const spaeter = jetzt0 + 49 * H;
  const z = IS.zeitlauf(db, spaeter); db = z.db;
  assert.ok(z.neu.some((n) => n.an === 'lis' && n.titel === 'Neuer offener Termin'));
  assert.ok(db.whatsapp.some((w) => w.terminId === id && !w.erledigt));
  db = run(db, 'lis', 'termin.zusagen', { id }, spaeter).db;
  assert.throws(() => run(db, 'max', 'termin.zusagen', { id }, spaeter), /voll/);
  assert.strictEqual(IS.besetzung(db.termine[0]).status, 'besetzt');
  assert.ok(!db.whatsapp.some((w) => w.terminId === id && !w.erledigt), 'Gruppennachricht nach Besetzung entfernt');
});

test('Vorrecht vorzeitig freigeben und sofort frei', () => {
  let { db, id } = neuerTermin(basis());
  db = run(db, 'flo', 'termin.freigeben', { id }).db;
  db = run(db, 'max', 'termin.zusagen', { id }).db;
  const b = neuerTermin(db, { sofortFrei: true, datum: '2027-01-21' });
  db = run(b.db, 'lis', 'termin.zusagen', { id: b.id }).db;
  assert.strictEqual(IS.besetzung(db.termine[1]).anzahl, 1);
});

test('Doppelbuchung wird verhindert', () => {
  let a = neuerTermin(basis(), { sofortFrei: true });
  let b = neuerTermin(a.db, { sofortFrei: true, beginn: '11:00', ende: '13:00' });
  let db = run(b.db, 'lis', 'termin.zusagen', { id: a.id }).db;
  assert.throws(() => run(db, 'lis', 'termin.zusagen', { id: b.id }), /selben Zeit/);
  assert.throws(() => run(db, 'flo', 'termin.eintragen', { id: b.id, personId: 'lis' }), /selben Zeit/);
});

test('Abmelden kurzfristig: Koordination wird informiert und Ersatz gesucht', () => {
  let { db, id } = neuerTermin(basis(), { sofortFrei: true, datum: '2027-01-08' });
  db = run(db, 'lis', 'termin.zusagen', { id }).db;
  db = run(db, 'max', 'termin.zusagen', { id }).db;
  db.whatsapp = [];
  const r = run(db, 'lis', 'termin.abmelden', { id, grund: 'krank' });
  assert.ok(r.neu.some((n) => n.an === 'flo' && n.titel === 'Abmeldung'));
  assert.ok(r.db.whatsapp.some((w) => w.art === 'ersatz'));
});

test('Erinnerungen 2 Tage vorher und am Vortag, Warnung und Fahrer fehlt', () => {
  let { db, id } = neuerTermin(basis(), { sofortFrei: true, datum: '2027-01-10' });
  db = run(db, 'lis', 'termin.zusagen', { id }).db;
  let z = IS.zeitlauf(db, new Date(2027, 0, 7, 10, 0).getTime()); // 3 Tage vorher
  assert.ok(z.neu.some((n) => n.an === 'flo' && /Noch nicht besetzt/.test(n.titel)));
  z = IS.zeitlauf(z.db, new Date(2027, 0, 8, 10, 0).getTime()); // 2 Tage vorher
  assert.ok(z.neu.some((n) => n.an === 'lis' && /Erinnerung/.test(n.titel)));
  assert.ok(z.neu.some((n) => n.an === 'ele' && /Fahrer fehlt/.test(n.titel)));
  const z2 = IS.zeitlauf(z.db, new Date(2027, 0, 9, 17, 0).getTime());
  assert.ok(!z2.neu.some((n) => /Morgen/.test(n.titel)), 'vor 18 Uhr noch nicht');
  const z3 = IS.zeitlauf(z2.db, new Date(2027, 0, 9, 18, 5).getTime());
  assert.ok(z3.neu.some((n) => n.an === 'lis' && /Morgen/.test(n.titel)));
  assert.strictEqual(IS.zeitlauf(z3.db, new Date(2027, 0, 9, 19, 0).getTime()).neu.length, 0, 'nichts doppelt');
});

test('Nachfassen 7 Tage vorher', () => {
  let { db } = neuerTermin(basis(), { sofortFrei: true, datum: '2027-01-30' });
  const z = IS.zeitlauf(db, new Date(2027, 0, 23, 10, 0).getTime());
  assert.ok(z.neu.some((n) => n.an === 'max' && /suchen noch/.test(n.titel)));
});

test('Fahrer: Team meldet sich selbst, Koordination legt fest', () => {
  let { db, id } = neuerTermin(basis(), { sofortFrei: true });
  db = run(db, 'lis', 'termin.zusagen', { id }).db;
  db = run(db, 'max', 'termin.zusagen', { id }).db;
  db = run(db, 'lis', 'termin.fahrer', { id, personId: 'lis' }).db;
  assert.throws(() => run(db, 'max', 'termin.fahrer', { id, personId: 'max' }), /fährt schon/);
  db = run(db, 'flo', 'termin.fahrer', { id, personId: 'max' }).db;
  assert.strictEqual(db.termine[0].fahrerId, 'max');
  assert.throws(() => run(db, 'flo', 'termin.fahrer', { id, personId: 'jul' }), /eingetragen/);
});

test('Rechte: Team darf keine Termine anlegen, Koordination keine Admins, Sicht ohne Tokens', () => {
  const db = basis();
  assert.throws(() => run(db, 'lis', 'termin.speichern', {}), /Koordination/);
  assert.throws(() => run(db, 'flo', 'person.speichern', { name: 'X', rolle: 'admin' }), /Admins/);
  assert.throws(() => run(db, 'lis', 'constructor', {}), /Unbekannte/);
  const s = IS.sichtFuer(db, 'lis');
  assert.ok(s.personen.every((p) => !p.token));
  assert.ok(!s.personen.find((p) => p.id === 'flo').email);
});

test('Fehler lassen die Datenbank unverändert', () => {
  const { db, id } = neuerTermin(basis());
  const vorher = JSON.stringify(db);
  assert.throws(() => run(db, 'flo', 'termin.speichern', { id, datum: '2027-02-30', beginn: '09:00', ende: '10:00', bedarf: 2, workshopText: 'a', schuleText: 'b' }));
  assert.strictEqual(JSON.stringify(db), vorher);
});

test('Lead: Team übernimmt selbst, Koordination legt fest, Austragen entfernt Lead', () => {
  let { db, id } = neuerTermin(basis(), { sofortFrei: true });
  db = run(db, 'lis', 'termin.zusagen', { id }).db;
  db = run(db, 'max', 'termin.zusagen', { id }).db;
  db = run(db, 'lis', 'termin.lead', { id, personId: 'lis' }).db;
  assert.throws(() => run(db, 'max', 'termin.lead', { id, personId: 'max' }), /Leitung/);
  db = run(db, 'lis', 'termin.abmelden', { id }).db;
  assert.strictEqual(db.termine[0].leadId, null);
});

test('Excel-Export: Monate, Rollen, Abgesagte, Initiativen', () => {
  let { db, id } = neuerTermin(basis(), { sofortFrei: true, ort: 'Graz', schueler: '22', packliste: 'Moderationskoffer', autoVon: '07:00', autoBis: '13:00', thema: 'Pitch', klasse: '4A' });
  db = run(db, 'lis', 'termin.zusagen', { id }).db;
  db = run(db, 'max', 'termin.zusagen', { id }).db;
  db = run(db, 'flo', 'termin.lead', { id, personId: 'lis' }).db;
  db = run(db, 'flo', 'termin.fahrer', { id, personId: 'lis' }).db;
  const b = neuerTermin(db, { sofortFrei: true, datum: '2027-01-25', auto: 'kein' });
  db = run(b.db, 'flo', 'termin.absagen', { id: b.id }).db;
  db = run(db, 'flo', 'projekt.speichern', { name: 'Recruitment', stand: 'Kurz vor Abschluss', bezirk: 'alle', verantwortlich: ['flo', 'jul'] }).db;
  const pid = db.projekte[0].id;
  db = run(db, 'flo', 'aufgabe.speichern', { projektId: pid, titel: 'Innoday', faellig: '2027-02-01' }).db;
  const x = IS.exportDaten(db, '2026-12', '2027-02');
  assert.deepStrictEqual(x.monate.map((m) => m.titel), ['12/26', '01/27', '02/27']);
  const z = x.monate[1].zeilen;
  assert.strictEqual(z.length, 2);
  assert.strictEqual(z[0].personen, 'Lisa (Lead, Autofahrer*in)\nMax');
  assert.strictEqual(z[0].auto, 'JA (FH-Auto)');
  assert.strictEqual(z[0].autoZeit, '07:00 - 13:00');
  assert.strictEqual(z[0].schule, 'MS Test (4A)');
  assert.strictEqual(z[0].thema, 'KI – Pitch');
  assert.ok(z[1].abgesagt);
  assert.strictEqual(IS.exportDaten(db, '2027-01', '2027-01', { abgesagte: false }).monate[0].zeilen.length, 1);
  assert.deepStrictEqual(x.initiativen[0], { name: 'Recruitment', stand: 'Kurz vor Abschluss', beschreibung: '', verantwortung: 'Florian, Julius', naechster: 'Innoday (bis 01.02.2027)', bezirk: 'alle' });
});

test('Person löschen: erst fragen bei kommenden Einsätzen, dann austragen; Name bleibt in alten Terminen', () => {
  let { db, id } = neuerTermin(basis(), { sofortFrei: true, datum: '2027-01-08' });
  db = run(db, 'lis', 'termin.zusagen', { id }).db;
  db.termine.push(Object.assign(JSON.parse(JSON.stringify(db.termine[0])), { id: 'alt', datum: '2026-12-01' }));
  assert.throws(() => run(db, 'flo', 'person.loeschen', { id: 'lis' }), /kommendem Termin/);
  assert.throws(() => run(db, 'flo', 'person.loeschen', { id: 'flo' }), /selbst/);
  assert.throws(() => run(db, 'flo', 'person.loeschen', { id: 'jul' }), /Admins/);
  const r = run(db, 'flo', 'person.loeschen', { id: 'lis', austragen: true });
  assert.strictEqual(r.ergebnis.ausgetragen, 1);
  assert.ok(!r.db.personen.find((p) => p.id === 'lis'));
  assert.strictEqual(r.db.termine[0].teilnehmer.length, 0);
  assert.strictEqual(IS.namen(r.db, r.db.termine.find((t) => t.id === 'alt')), 'Lisa');
  assert.throws(() => run(r.db, 'jul', 'person.loeschen', { id: 'jul' }), /selbst/);
});

test('Abwesenheit: keine Mitteilung an Abwesende, Warnung bei Kollision', () => {
  let db = basis();
  db = run(db, 'max', 'abwesenheit.speichern', { von: '2027-01-15', bis: '2027-01-25' }).db;
  const r = run(db, 'flo', 'termin.speichern', { datum: '2027-01-20', beginn: '09:00', ende: '11:00', bedarf: 2, workshopText: 'KI', schuleText: 'X', auto: 'kein', sofortFrei: true });
  assert.ok(r.neu.some((n) => n.an === 'lis'));
  assert.ok(!r.neu.some((n) => n.an === 'max'));
  assert.throws(() => run(db, 'lis', 'abwesenheit.loeschen', { id: db.abwesenheiten[0].id }), /eigene/);
  assert.strictEqual(IS.sichtFuer(db, 'lis').abwesenheiten.length, 0);
});

test('Ideen: anlegen, in Termin umwandeln (erledigt), im Export nur offene', () => {
  let db = run(basis(), 'flo', 'idee.speichern', { titel: 'HAK Hartberg', ort: 'Hartberg', auto: 'JA', zusatz: 'im Juni nachfragen' }).db;
  db = run(db, 'flo', 'idee.speichern', { titel: 'BULME' }).db;
  assert.strictEqual(IS.exportDaten(db, '2027-01', '2027-01').ideen.length, 2);
  db = run(db, 'flo', 'termin.speichern', { ideeId: db.ideen[0].id, datum: '2027-01-20', beginn: '09:00', ende: '11:00', bedarf: 2, workshopText: 'KI', schuleText: 'HAK Hartberg', auto: 'kein' }).db;
  assert.strictEqual(db.ideen[0].status, 'erledigt');
  assert.deepStrictEqual(IS.exportDaten(db, '2027-01', '2027-01').ideen.map((i) => i.titel), ['BULME']);
  assert.strictEqual(IS.sichtFuer(db, 'lis').ideen.length, 0);
});

test('Material: mehrere Dateien, gleicher Name = neue Version, Löschen meldet Datei-IDs, alte Versionen werden übernommen', () => {
  let db = run(basis(), 'flo', 'material.speichern', { name: 'KI', kategorie: 'Präsentationen' }).db;
  const mid = db.material[0].id;
  db = run(db, 'flo', 'material.datei', { id: mid, datei: 'Folien.pdf', dateiId: 'f1' }).db;
  db = run(db, 'flo', 'material.datei', { id: mid, datei: 'Arbeitsblatt.pdf', dateiId: 'f2' }).db;
  const r = run(db, 'flo', 'material.datei', { id: mid, datei: 'folien.PDF', dateiId: 'f3' });
  assert.ok(r.ergebnis.neueVersion);
  db = r.db;
  assert.strictEqual(db.material[0].dateien.length, 2);
  assert.strictEqual(db.material[0].dateien[0].versionen.length, 2);
  const weg = run(db, 'flo', 'material.dateiLoeschen', { id: mid, dateiId: db.material[0].dateien[0].id });
  assert.deepStrictEqual(weg.ergebnis.entfernt, ['f1', 'f3']);
  const alt = basis(); alt.material = [{ id: 'm', name: 'Alt', versionen: [{ nr: 1, datei: 'a.pdf', dateiId: 'x' }, { nr: 2, datei: 'a.pdf', dateiId: 'y' }, { nr: 3, link: 'https://x.at' }] }];
  const n = IS.normalisieren(JSON.parse(JSON.stringify(alt)));
  assert.strictEqual(n.material[0].dateien.length, 2);
  assert.strictEqual(n.material[0].dateien[0].versionen.length, 2);
  assert.throws(() => run(db, 'lis', 'material.datei', { id: mid, datei: 'x' }), /Koordination/);
});

test('Ablaufplan: Vorlage wird an die Dauer angepasst, feste Phasen bleiben, Summe stimmt', () => {
  const ws = { ablauf: IS.ablaufAusText('10 Begrüßung\n20 Input\n40 Stationen\n15 Pause\n40 Umsetzung\n10 Feedback') };
  assert.ok(ws.ablauf[3].pause && ws.ablauf[0].fest && ws.ablauf[5].fest);
  for (const [b, e] of [['08:00', '11:00'], ['08:00', '10:00'], ['09:00', '13:00'], ['08:00', '08:45']]) {
    const l = IS.ablaufVorschlag(ws, b, e), min = (IS.lokalMs('2000-01-01', e) - IS.lokalMs('2000-01-01', b)) / 60000;
    assert.strictEqual(l.reduce((a, x) => a + x.dauer, 0), min, b + '–' + e);
  }
  const lang = IS.ablaufVorschlag(ws, '08:00', '12:00');
  assert.strictEqual(lang[0].dauer, 10); assert.strictEqual(lang[3].dauer, 15);
  const gen = IS.ablaufVorschlag(null, '08:00', '12:00');
  assert.strictEqual(gen.filter((x) => x.pause).length, 2);
  assert.strictEqual(gen.reduce((a, x) => a + x.dauer, 0), 240);
  let db = basis();
  db = run(db, 'flo', 'termin.speichern', { datum: '2027-01-20', beginn: '09:00', ende: '11:00', bedarf: 2, workshopText: 'X', schuleText: 'Y', auto: 'kein', aufbau: 20, ablauf: [{ titel: 'Start', dauer: 60 }, { titel: 'Pause', dauer: 10 }, { titel: '', dauer: 5 }] }).db;
  assert.strictEqual(db.termine[0].ablauf.length, 2);
  assert.ok(db.termine[0].ablauf[1].pause);
  assert.deepStrictEqual(IS.ablaufZeiten(db.termine[0]).map((z) => z.von + '-' + z.bis), ['09:00-10:00', '10:00-10:10']);
});

test('Workshop-Vorlagen aus den Folien: Summen stimmen, Schwerpunkte, Übernehmen nur fehlender', () => {
  for (const v of IS.WORKSHOP_VORLAGEN) {
    const w = IS.vorlageAlsWorkshop(v);
    for (const a of [w.ablauf].concat(w.varianten.map((x) => x.ablauf))) assert.strictEqual(a.reduce((s, x) => s + x.dauer, 0), v.dauer, v.name);
    for (const sp of IS.schwerpunkte(w).concat([{ name: '' }])) {
      const l = IS.ablaufVorschlag(w, '08:00', '11:30', sp.name);
      assert.strictEqual(l.reduce((s, x) => s + x.dauer, 0), 210, v.name + ' ' + sp.name);
    }
  }
  const jc = IS.vorlageAlsWorkshop(IS.WORKSHOP_VORLAGEN.find((v) => v.key === 'is-002'));
  assert.deepStrictEqual(IS.schwerpunkte(jc).map((x) => x.name), ['Produkt weiterentwickeln', 'Vision, Mission, Strategie', 'Logo & Marketing']);
  assert.ok(IS.ablaufVorschlag(jc, '08:00', '11:00', 'Logo & Marketing').some((x) => /Morphologische/.test(x.titel)));
  assert.ok(IS.ablaufVorschlag(jc, '08:00', '11:00', 'gibt es nicht').some((x) => /SCAMPER/.test(x.titel)));
  // Text mit Abschnitten hin und zurück
  const t = IS.workshopAblaufAlsText(jc), zurueck = IS.workshopAblaufAusText(t);
  assert.strictEqual(zurueck.varianten.length, 3); assert.strictEqual(IS.workshopAblaufAlsText(Object.assign({}, jc, zurueck)), t);
  // Übernehmen: vorhandener Name wird nicht doppelt angelegt, zweites Mal passiert nichts
  let db = basis();
  db = run(db, 'flo', 'workshop.speichern', { name: 'Pitch Training', dauer: 90, bedarf: 2 }).db;
  assert.throws(() => run(db, 'lis', 'workshop.vorlagen', {}), /Koordination/);
  let r = run(db, 'flo', 'workshop.vorlagen', {}); db = r.db;
  assert.strictEqual(r.ergebnis.neu, IS.WORKSHOP_VORLAGEN.length - 1);
  assert.strictEqual(db.workshops.filter((w) => /pitch/i.test(w.name)).length, 1);
  assert.strictEqual(run(db, 'flo', 'workshop.vorlagen', {}).ergebnis.neu, 0);
  // Termin mit Schwerpunkt
  const w2 = db.workshops.find((w) => w.vorlage === 'is-002');
  db = run(db, 'flo', 'termin.speichern', { datum: '2027-01-20', beginn: '09:00', ende: '12:00', bedarf: 2, workshopId: w2.id, variante: 'Vision, Mission, Strategie', schuleText: 'Y', auto: 'kein' }).db;
  assert.strictEqual(db.termine[0].variante, 'Vision, Mission, Strategie');
  // Workshop mit eigenem Standard und Schwerpunkten speichern
  db = run(db, 'flo', 'workshop.speichern', { id: w2.id, name: w2.name, dauer: 180, bedarf: 2, ablaufText: '10 Start\n160 Arbeit\n10 Ende\n\n# Kurz\n5 Start\n50 Arbeit\n5 Ende' }).db;
  const w3 = db.workshops.find((w) => w.id === w2.id);
  assert.deepStrictEqual(IS.schwerpunkte(w3).map((x) => x.name), ['', 'Kurz']);
  // Neue Installation startet mit den Vorlagen
  const neu = IS.adminAnlegen(IS.neueDb(), 'Julius', 'j@x.at', jetzt0).db;
  assert.strictEqual(neu.workshops.length, IS.WORKSHOP_VORLAGEN.length);
  assert.strictEqual(IS.adminAnlegen(neu, 'Julius', 'j@x.at', jetzt0).db.workshops.length, IS.WORKSHOP_VORLAGEN.length);
});

test('Honorarnote: Steiermark und Marketing getrennt, Zeiten inkl. Fahrt, eigene Änderungen, Erinnerung am 25.', () => {
  assert.strictEqual(IS.bundeslandAusPlz('Meierhofplatz 7, 7423 Pinkafeld'), 'Burgenland');
  assert.strictEqual(IS.bundeslandAusPlz('8970 Schladming'), 'Steiermark');
  assert.strictEqual(IS.bundeslandAusPlz('8380 Jennersdorf'), 'Burgenland');
  assert.strictEqual(IS.bundeslandAusPlz('9020 Klagenfurt'), 'Kärnten');
  let db = basis();
  db.schulen = [{ id: 's1', name: 'BULME', adresse: 'Ibererstraße 15, 8051 Graz' }, { id: 's2', name: 'HLW Pinkafeld', adresse: '7423 Pinkafeld' }];
  const mk = (extra) => { const r = run(db, 'flo', 'termin.speichern', Object.assign({ bedarf: 2, auto: 'fh', workshopText: 'JC', sofortFrei: true }, extra)); db = r.db; return r.ergebnis.id; };
  const a = mk({ datum: '2027-01-12', beginn: '08:00', ende: '12:00', schuleId: 's1', autoVon: '07:30', autoBis: '12:30', aufbau: 30 });
  const b = mk({ datum: '2027-01-14', beginn: '08:00', ende: '13:00', schuleId: 's2', autoVon: '06:30', autoBis: '15:30' });
  const c = mk({ datum: '2027-01-20', beginn: '09:00', ende: '11:00', schuleId: 's1', auto: 'kein', aufbau: 30, bundesland: 'Kärnten' });
  for (const id of [a, b, c]) db = run(db, 'lis', 'termin.zusagen', { id }, jetzt0 + 60 * H).db;
  db = run(db, 'lis', 'honorar.extra', { datum: '2027-01-05', leistung: 'Innoday', von: '08:30', bis: '12:30', bundesland: 'Steiermark' }).db;
  let n = IS.honorarnoten(db, 'lis', '2027-01', jetzt0);
  assert.deepStrictEqual(n.map((x) => [x.gruppe, x.kostenstelle, x.stunden, x.summe]), [['heimat', '31610', 9, 144], ['marketing', '31540', 11.5, 184]]);
  assert.strictEqual(n[1].anmerkung, 'Workshops und Veranstaltungen Jänner 2027 - Burgenland, Kärnten');
  assert.deepStrictEqual(n[0].zeilen.map((z) => z.leistung + ' ' + z.von + '-' + z.bis), ['Innoday 08:30-12:30', 'BULME 07:30-12:30']);
  // eigene Zeiten und km-Geld; andere dürfen nicht
  db = run(db, 'lis', 'honorar.zeile', { terminId: b, von: '06:00', leistung: 'HLW Pinkafeld (Junior Company)' }).db;
  db = run(db, 'lis', 'honorar.note', { monat: '2027-01', gruppe: 'marketing', km: '12,40' }).db;
  assert.throws(() => run(db, 'max', 'honorar.zeile', { personId: 'lis', terminId: b, von: '05:00' }), /Koordination/);
  n = IS.honorarnoten(db, 'lis', '2027-01', jetzt0);
  assert.strictEqual(n[1].stunden, 12); assert.strictEqual(n[1].gesamt, 204.4); assert.ok(n[1].zeilen[0].geaendert);
  db = run(db, 'lis', 'honorar.zeile', { terminId: b, zuruecksetzen: true }).db;
  assert.strictEqual(IS.honorarnoten(db, 'lis', '2027-01', jetzt0)[1].stunden, 11.5);
  // eigener Stundensatz
  db = run(db, 'flo', 'person.speichern', { id: 'lis', name: 'Lisa', rolle: 'team', honorarSatz: '18' }).db;
  assert.strictEqual(IS.honorarnoten(db, 'lis', '2027-01', jetzt0)[0].summe, 162);
  // Teamsicht: nur eigene Extras, Honorar-Einstellungen sichtbar
  const sicht = IS.sichtFuer(db, 'max');
  assert.strictEqual(sicht.honorarExtra.length, 0); assert.strictEqual(sicht.einstellungen.honorarKostenstelleMarketing, '31540');
  // Erinnerung am 25. um 9 Uhr, einmal pro Monat, nur an Leute mit Einsätzen
  const am25 = new Date(2027, 0, 25, 9, 5).getTime();
  let z = IS.zeitlauf(db, new Date(2027, 0, 24, 12, 0).getTime());
  assert.ok(!z.db.mitteilungen.some((m) => m.art === 'honorar'));
  z = IS.zeitlauf(db, am25);
  const hm = z.db.mitteilungen.filter((m) => m.art === 'honorar');
  assert.deepStrictEqual(hm.map((m) => m.an), ['lis']);
  assert.strictEqual(IS.zeitlauf(z.db, am25 + H).db.mitteilungen.filter((m) => m.art === 'honorar').length, 1);
  // PDF entsteht
  const HP = require('../src/pdf.js');
  const pdf = Buffer.from(HP.erstellen(IS.honorarnoten(db, 'lis', '2027-01', jetzt0), '2027-01-27')).toString('latin1');
  assert.ok(pdf.startsWith('%PDF-') && pdf.includes('/Count 2') && pdf.includes('(31540)') && pdf.includes('(Lisa)') && pdf.includes('/Prev '));
});

test('Absagen/Reaktivieren nur einmal (keine doppelten Mitteilungen); Demo-Daten laden fehlerfrei', () => {
  let { db, id } = neuerTermin(basis(), { sofortFrei: true });
  db = run(db, 'lis', 'termin.zusagen', { id }).db;
  assert.throws(() => run(db, 'flo', 'termin.reaktivieren', { id }), /nicht abgesagt/);
  db = run(db, 'flo', 'termin.absagen', { id }).db;
  const n = db.mitteilungen.filter((m) => m.art === 'abgesagt').length;
  assert.throws(() => run(db, 'flo', 'termin.absagen', { id }), /schon abgesagt/);
  assert.strictEqual(db.mitteilungen.filter((m) => m.art === 'abgesagt').length, n);
  db = run(db, 'flo', 'termin.reaktivieren', { id }).db;
  assert.strictEqual(IS.finde(db.termine, id).status, 'geplant');
  // demo.js (läuft nur im Browser) muss sich laden lassen und gültige Daten liefern
  const vm = require('vm'), fs = require('fs');
  const ctx = vm.createContext({ IS });
  vm.runInContext(fs.readFileSync(__dirname + '/../src/demo.js', 'utf8') + ';this.DEMO = DEMO;', ctx);
  const demo = ctx.DEMO.beispiel(Date.now());
  assert.ok(demo.termine.length >= 8 && demo.workshops.length === IS.WORKSHOP_VORLAGEN.length);
  const k = demo.personen.find((p) => p.rolle === 'koordination');
  assert.ok(IS.ausfuehren(demo, 'termin.freigeben', { id: 't4' }, { wer: k.id, jetzt: Date.now() }).db);
});
