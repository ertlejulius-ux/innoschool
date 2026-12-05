/* Beispieldaten für die Demo (nur im Browser, ohne Server). */
var DEMO = (function () {
  function beispiel(jetzt) {
    var db = IS.neueDb(), H = IS.STUNDE, D = IS.TAG;
    db.einstellungen.koordTel = '+43 660 0000001';
    function tag(n) { return IS.datumVon(jetzt + n * D); }
    db.personen = [
      { id: 'flo', name: 'Florian Leitner', rolle: 'koordination', vorrecht: true, tel: '+43 660 0000001', email: 'florian@is-orga.at', push: true },
      { id: 'ele', name: 'Elena Kazarov', rolle: 'koordination', vorrecht: true, tel: '+43 660 0000002', email: 'elena@is-orga.at', push: true },
      { id: 'jul', name: 'Julius Ertle', rolle: 'admin', vorrecht: false, tel: '+43 660 0000003', email: 'julius@is-orga.at', push: true },
      { id: 'lis', name: 'Lisa Hofer', rolle: 'team', tel: '+43 660 0000004', email: 'lisa@beispiel.at', push: true },
      { id: 'max', name: 'Max Gruber', rolle: 'team', tel: '+43 660 0000005', email: 'max@beispiel.at', push: false },
      { id: 'sar', name: 'Sarah Wimmer', rolle: 'team', tel: '+43 660 0000006', email: '', push: true },
      { id: 'tob', name: 'Tobias Berger', rolle: 'team', tel: '+43 660 0000007', email: 'tobias@beispiel.at', push: true },
      { id: 'ann', name: 'Anna Steiner', rolle: 'team', tel: '+43 660 0000008', email: 'anna@beispiel.at', push: false },
      { id: 'dav', name: 'David Huber', rolle: 'team', tel: '+43 660 0000009', email: 'david@beispiel.at', push: true },
      { id: 'len', name: 'Lena Moser', rolle: 'team', tel: '+43 660 0000010', email: 'lena@beispiel.at', push: true }
    ].map(function (p) { p.aktiv = true; p.token = 'demo-' + p.id; p.erstellt = jetzt - 30 * D; return p; });

    db.schulen = [
      { id: 's1', ort: 'Graz', name: 'MS Graz-St. Peter', adresse: 'Petersgasse 10, 8010 Graz', kontaktName: 'Mag. Karin Pichler', kontaktTel: '+43 316 000001', kontaktMail: 'k.pichler@schule.at' },
      { id: 's2', ort: 'Leoben', name: 'VS Leoben-Stadt', adresse: 'Schulgasse 3, 8700 Leoben', kontaktName: 'Dipl.-Päd. Thomas Reiter', kontaktTel: '+43 3842 00002', kontaktMail: '' },
      { id: 's3', ort: 'Weiz', name: 'HTL Weiz', adresse: 'Dr.-Karl-Widdmann-Str. 40, 8160 Weiz', kontaktName: 'DI Martina Lang', kontaktTel: '+43 3172 00003', kontaktMail: 'lang@htl.at' },
      { id: 's4', ort: 'Graz', name: 'BORG Dreierschützengasse', adresse: 'Dreierschützengasse 15, 8020 Graz', kontaktName: 'Mag. Stefan Koller', kontaktTel: '+43 316 000004', kontaktMail: '' },
      { id: 's5', ort: 'Graz', name: 'BG/BRG Kirchengasse', adresse: 'Kirchengasse 5, 8010 Graz', kontaktName: 'Mag. Julia Fuchs', kontaktTel: '+43 316 000005', kontaktMail: 'fuchs@bg.at' },
      { id: 's6', ort: 'Pinkafeld', name: 'HLW Pinkafeld', adresse: 'Meierhofplatz 7, 7423 Pinkafeld', kontaktName: 'Mag. Eva Horvath', kontaktTel: '+43 3357 00006', kontaktMail: '' }
    ];
    // Die echten InnoSchool-Workshops (aus den Folien), mit festen IDs für die Demo
    db.workshops = IS.WORKSHOP_VORLAGEN.map(function (v) { var w = IS.vorlageAlsWorkshop(v); w.id = 'w' + v.key.slice(3); return w; });
    function t(id, n, beginn, ende, w, s, bedarf, auto, leute, extra) {
      var sch = IS.finde(db.schulen, s);
      var x = { id: id, datum: tag(n), beginn: beginn, ende: ende, workshopId: w, workshopText: '', schuleId: s, schuleText: '', bedarf: bedarf,
        adresse: sch.adresse, ort: sch.ort, packliste: (IS.finde(db.workshops, w) || {}).packliste || '', thema: '', schueler: '', autoVon: '', autoBis: '', leadId: null, kontaktName: sch.kontaktName, kontaktTel: sch.kontaktTel, kontaktMail: sch.kontaktMail, klasse: '', auto: auto,
        fahrerId: null, treffpunkt: '', notiz: '', status: 'geplant', erstellt: jetzt - 10 * D, vorrechtBis: jetzt - 8 * D, geoeffnetGemeldet: true,
        teilnehmer: leute.map(function (p) { return { personId: p, zeit: jetzt - 5 * D }; }), erinnert: {} };
      for (var k in extra) x[k] = extra[k];
      x.aufbau = 30; x.ablauf = IS.ablaufVorschlag(IS.finde(db.workshops, x.workshopId), x.beginn, x.ende, x.variante);
      db.termine.push(x);
    }
    t('t1', 1, '08:30', '11:30', 'w001', 's1', 2, 'fh', ['flo', 'lis'], { leadId: 'flo', schueler: '22', autoVon: '07:30', autoBis: '12:30', klasse: '3B', treffpunkt: '7:45 Büro, FH-Parkplatz', erinnert: { vorher: true }, nachgefasst: true, gewarnt: false });
    t('t2', 3, '09:00', '11:00', 'w005', 's2', 2, 'miet', ['max'], { schueler: '18', autoVon: '07:30', autoBis: '12:30', klasse: '4A', nachgefasst: true, gewarnt: true, notiz: 'Mietauto ist reserviert (Abholung 7:30).' });
    t('t3', 6, '08:00', '11:30', 'w007', 's3', 3, 'eigen', ['ele', 'sar', 'tob'], { fahrerId: 'tob', leadId: 'ele', schueler: '24', autoVon: '06:45', autoBis: '13:00', thema: 'Diplomarbeiten', klasse: '5AHEL' });
    t('t4', 10, '10:00', '13:00', 'w002', 's4', 2, 'fh', [], { variante: 'Vision, Mission, Strategie', erstellt: jetzt - 20 * H, vorrechtBis: jetzt + 28 * H, geoeffnetGemeldet: false });
    t('t5', 14, '08:00', '10:30', 'wki', 's5', 2, 'fh', ['ann'], {});
    t('t6', 21, '09:00', '11:00', 'w003', 's5', 2, 'kein', ['ele'], { erstellt: jetzt - 40 * H, vorrechtBis: jetzt + 8 * H, geoeffnetGemeldet: false });
    t('t7', -5, '08:30', '11:30', 'w006', 's3', 2, 'fh', ['lis', 'max'], { fahrerId: 'max', leadId: 'lis', schueler: '20', autoVon: '07:30', autoBis: '12:30', klasse: '4AHEL', erinnert: { vorher: true, vortag: true } });
    t('t8', 17, '13:00', '15:30', 'w000', 's1', 2, 'kein', [], { status: 'abgesagt', schuleId: 's1', thema: 'Nachhaltige Ernährung' });
    t('t9', 8, '08:00', '13:00', 'w001', 's6', 2, 'miet', ['lis', 'flo'], { fahrerId: 'flo', leadId: 'flo', schueler: '26', autoVon: '06:30', autoBis: '15:00', klasse: '3HLW', nachgefasst: true });
    db.honorarExtra = [{ id: 'h1', personId: 'lis', datum: tag(-1), leistung: 'Innoday', von: '08:30', bis: '12:30', bundesland: 'Steiermark' }];

    db.whatsapp.push({ id: 'wa1', zeit: jetzt - 20 * H, terminId: 't2', art: 'nachfassen', erledigt: false,
      text: 'Noch offen\n\n' + IS.terminKurz(db, IS.finde(db.termine, 't2')) + '\n\nWer kann? ' + IS.terminLink(db, IS.finde(db.termine, 't2')) });

    db.projekte = [
      { id: 'pr1', name: 'Power UP 2026 – Inklusions-Lab', status: 'aktiv', stand: 'Konzept in Erarbeitung', bezirk: 'Steiermark', verantwortlich: ['jul', 'flo'], erstellt: jetzt - 3 * D, beschreibung: 'Einreichung bei Volksbank Power UP: 16 Workshops in 4 Einrichtungen.',
        aufgaben: [
          { id: 'a1', titel: 'Proposal an Florian schicken', zustaendig: 'jul', faellig: '2026-12-10', erledigt: false },
          { id: 'a2', titel: 'Abstimmung mit Ani', zustaendig: 'jul', faellig: '', erledigt: false },
          { id: 'a3', titel: 'Einreichung als PDF auf regional-verpflichtet.at', zustaendig: 'flo', faellig: '2026-12-31', erledigt: false },
          { id: 'a4', titel: 'Budget (5.000 €) gegenrechnen', zustaendig: 'ele', faellig: '', erledigt: true }
        ] },
      { id: 'pr2', name: 'Methodenkoffer KI-Workshop', status: 'aktiv', stand: 'Kurz vor Abschluss', bezirk: 'alle', verantwortlich: ['ele'], erstellt: jetzt - 12 * D, beschreibung: '',
        aufgaben: [
          { id: 'a5', titel: 'Kartenset drucken', zustaendig: 'lis', faellig: tag(9), erledigt: false },
          { id: 'a6', titel: 'Feedbackbogen überarbeiten', zustaendig: 'max', faellig: '', erledigt: false }
        ] }
    ];
    function datei(n, nr, tage, wer, notiz) { var v = []; for (var k = 1; k <= nr; k++) v.push({ nr: k, zeit: jetzt - (tage + (nr - k) * 30) * D, wer: wer, dateiId: '', dateiPfad: '', inhalt: null, groesse: 1200000 + k * 90000, typ: 'application/pdf', notiz: k === nr ? notiz : '' }); return { id: 'd' + n.length + nr + tage, name: n, link: '', versionen: v }; }
    db.material = [
      { id: 'm1', name: 'Junior Company Ideation – Folien', kategorie: 'Präsentationen', beschreibung: 'Deutsch und Englisch', workshopIds: ['w001'],
        dateien: [datei('001 _Junior Company-Ideation_2026.pptx', 2, 6, 'Elena Kazarov', 'Methode à la Karten neu'), datei('001_Junior_Company-Ideation_2026_EN.pptx', 1, 60, 'Florian Leitner', '')] },
      { id: 'm2', name: 'Junior Company Weiterentwicklung – Folien', kategorie: 'Präsentationen', beschreibung: 'Ausgeblendete Folien nur, wenn die Klasse Teil 1 nicht hatte', workshopIds: ['w002'], dateien: [datei('002 Junior Company - Weiterentwicklung_Neu.pptx', 1, 60, 'Florian Leitner', '')] },
      { id: 'm5', name: 'Diplomarbeit – Folien Teil 1 und 2', kategorie: 'Präsentationen', beschreibung: '', workshopIds: ['w006', 'w007'], dateien: [datei('006 Diplomarbeitsworkshop-Teil 1.pptx', 1, 60, 'Elena Kazarov', ''), datei('007 Diplomarbeitsweiterentwicklungsworkshop.pptx', 1, 60, 'Elena Kazarov', '')] },
      { id: 'm3', name: 'Checkliste FH-Auto', kategorie: 'Organisation', beschreibung: 'Schlüssel, Fahrtenbuch, Tankkarte', workshopIds: [], dateien: [datei('Checkliste_FH-Auto.pdf', 1, 90, 'Elena Kazarov', '')] },
      { id: 'm4', name: '6-3-5-Methode', kategorie: 'Methoden', beschreibung: 'Vorlage zum Ausdrucken', workshopIds: ['w000', 'w006'], dateien: [datei('635_Vorlage.pdf', 3, 12, 'Florian Leitner', 'Größere Felder')] }
    ];
    db.ideen = [
      { id: 'i1', titel: 'Pitch-Training Innovation@School', ort: 'Kärnten', auto: 'JA', zusatz: 'Ende April kontaktieren', status: 'offen', erstellt: jetzt - 20 * D },
      { id: 'i2', titel: 'Hackathon OM x HAK Judenburg', ort: 'Knittelfeld', auto: 'JA', zusatz: 'HAK Judenburg gegen 15.04. kontaktieren', status: 'offen', erstellt: jetzt - 15 * D },
      { id: 'i3', titel: 'BENKO Business School, Open House', ort: 'Graz', auto: 'NEIN', zusatz: 'Im Juni nachfragen', status: 'offen', erstellt: jetzt - 8 * D }
    ];
    db.abwesenheiten = [
      { id: 'ab1', personId: 'dav', von: tag(5), bis: tag(16), notiz: 'Prüfungszeit' },
      { id: 'ab2', personId: 'lis', von: tag(20), bis: tag(24), notiz: 'Urlaub' }
    ];
    db.nachrichten = [{ id: 'n1', zeit: jetzt - 2 * D, von: 'flo', text: 'Bitte die FH-Autoschlüssel nach dem Einsatz bis 17 Uhr im Büro abgeben. Danke!' }];
    db.mitteilungen = [
      { id: 'mi1', zeit: jetzt - 2 * D, an: 'lis', titel: 'Nachricht von Florian Leitner', text: db.nachrichten[0].text, terminId: null, art: 'nachricht', gelesen: true, push: 'zugestellt', mail: 'zugestellt' },
      { id: 'mi2', zeit: jetzt - 3 * H, an: 'lis', titel: 'Erinnerung: Einsatz in 2 Tagen', text: IS.details(db, IS.finde(db.termine, 't1')), terminId: 't1', art: 'erinnerung', gelesen: false, push: 'zugestellt', mail: 'zugestellt' }
    ];
    db.protokoll = [
      { zeit: jetzt - 10 * D, wer: 'Florian Leitner', text: 'Termin angelegt', terminId: 't1' },
      { zeit: jetzt - 5 * D, wer: 'Lisa Hofer', text: 'Lisa Hofer hat zugesagt', terminId: 't1' },
      { zeit: jetzt - 5 * D, wer: 'Max Gruber', text: 'Max Gruber hat zugesagt', terminId: 't2' },
      { zeit: jetzt - 20 * H, wer: 'Automatik', text: 'Nachgefasst: noch nicht besetzt', terminId: 't2' },
      { zeit: jetzt - 20 * H, wer: 'Elena Kazarov', text: 'Termin angelegt', terminId: 't4' }
    ];
    return db;
  }
  return { beispiel: beispiel };
})();
