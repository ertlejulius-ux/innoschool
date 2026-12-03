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
