const test = require('node:test');
const assert = require('node:assert');
const IS = require('../src/logic.js');
const X = require('../src/xlsx.js');

test('Excel-Datei ist ein gültiges ZIP mit beiden Blättern und dem Termin', () => {
  let db = IS.neueDb();
  db.personen = [{ id: 'flo', name: 'Florian', rolle: 'koordination', vorrecht: true, aktiv: true, token: 'a' }];
  const r = IS.ausfuehren(db, 'termin.speichern', { datum: '2027-01-20', beginn: '09:00', ende: '11:00', bedarf: 2, workshopText: 'KI & <Test>', schuleText: 'HAK Weiz', auto: 'kein', sofortFrei: true }, { wer: 'flo', jetzt: new Date(2027, 0, 4).getTime() });
  const bytes = X.erstellen(IS.exportDaten(r.db, '2027-01', '2027-01'), { info: 'Test' });
  const text = Buffer.from(bytes).toString('latin1');
  assert.strictEqual(text.slice(0, 2), 'PK');
  assert.ok(text.includes('xl/worksheets/sheet2.xml'));
  assert.ok(text.includes('KI &amp; &lt;Test&gt;'));
  assert.ok(text.includes('<v>46407</v>'), 'Datum als Excel-Datum (20.01.2027)');
});

test('Ideen stehen rechts neben den Terminen (Spalten N–Q)', () => {
  let db = IS.neueDb();
  db.personen = [{ id: 'flo', name: 'Florian', rolle: 'koordination', vorrecht: true, aktiv: true, token: 'a' }];
  db = IS.ausfuehren(db, 'idee.speichern', { titel: 'Hackathon Weiz', ort: 'Weiz', auto: 'JA', zusatz: 'im Juni fragen' }, { wer: 'flo', jetzt: Date.now() }).db;
  const text = Buffer.from(X.erstellen(IS.exportDaten(db, '2027-01', '2027-01'), {})).toString('utf8');
  assert.ok(text.includes('r="N3"') && text.includes('Geplant/Ideen'));
  assert.ok(text.includes('r="N4"') && text.includes('Hackathon Weiz'));
});
