/* InnoSchool Einsatzplanung v2 – gemeinsame Logik (Browser-Demo und Server).
   Bewusst ES5-nah geschrieben, damit sie auch in der PocketBase-Laufzeit (goja) läuft.
   Alle Änderungen laufen über ausfuehren(db, aktion, daten, ctx): die Aktion arbeitet auf einer Kopie,
   bei einem Fehler bleibt die Datenbank unverändert. Automatik: zeitlauf(db, jetzt). */
var IS = (function () {
  'use strict';

  var STUNDE = 3600000, TAG = 24 * STUNDE;
  var ROLLEN = { team: 1, koordination: 2, admin: 3 };
  var AUTOS = { fh: 'FH-Auto', miet: 'Mietauto', eigen: 'Eigenes Auto', kein: 'Kein Auto' };

  function Fehler(text, code) { var e = new Error(text); e.code = code || 400; e.fachlich = true; return e; }
  function kopie(x) { return JSON.parse(JSON.stringify(x)); }
  function text(x, max) { x = (x === undefined || x === null) ? '' : String(x).trim(); return x.length > (max || 500) ? x.slice(0, max || 500) : x; }
  var ZEICHEN = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789', zufallsQuelle = null;
  // Sichere Zufallszeichen: am Server über $security, im Browser über crypto
  function zufall(n) {
    n = n || 10;
    if (zufallsQuelle) return zufallsQuelle(n, ZEICHEN);
    var s = '', i;
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      var b = new Uint32Array(n); crypto.getRandomValues(b);
      for (i = 0; i < n; i++) s += ZEICHEN.charAt(b[i] % ZEICHEN.length);
      return s;
    }
    for (i = 0; i < n; i++) s += ZEICHEN.charAt(Math.floor(Math.random() * ZEICHEN.length));
    return s;
  }
  function setzeZufall(fn) { zufallsQuelle = fn; }
  function neueId(p) { return (p || 'x') + Date.now().toString(36) + zufall(5); }
  function zwei(n) { return (n < 10 ? '0' : '') + n; }

  function istDatum(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return false;
    var t = d.split('-'), dt = new Date(+t[0], +t[1] - 1, +t[2]);
    return dt.getFullYear() === +t[0] && dt.getMonth() === +t[1] - 1 && dt.getDate() === +t[2];
  }
  function istZeit(z) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(z || ''); }
  // Lokale Zeit (Server läuft mit TZ=Europe/Vienna)
  function lokalMs(datum, zeit) {
    var d = datum.split('-'), z = (zeit || '00:00').split(':');
    return new Date(+d[0], +d[1] - 1, +d[2], +z[0], +z[1]).getTime();
  }
  function datumVon(ms) { var d = new Date(ms); return d.getFullYear() + '-' + zwei(d.getMonth() + 1) + '-' + zwei(d.getDate()); }
  function zeitVon(ms) { var d = new Date(ms); return zwei(d.getHours()) + ':' + zwei(d.getMinutes()); }
  var WTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  var MONAT = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function datumLang(datum) { var ms = lokalMs(datum, '12:00'), d = new Date(ms); return WTAG[d.getDay()] + ', ' + d.getDate() + '. ' + MONAT[d.getMonth()]; }
  function datumKurz(datum) { var d = new Date(lokalMs(datum, '12:00')); return WTAG[d.getDay()] + ' ' + d.getDate() + '.' + (d.getMonth() + 1) + '.'; }
  function wannText(ms) { return datumKurz(datumVon(ms)) + ' ' + zeitVon(ms); }

  /* ---------- Ablaufplan ---------- */
  // Zeile: { titel, dauer (Min.), fest (wird beim Anpassen an die Dauer nicht verändert), pause }
  function phase_(titel, dauer, fest, pause) { return { titel: titel, dauer: dauer, fest: !!fest, pause: !!pause }; }
  function istPauseTitel(t) { return /^pause\b/i.test(String(t || '').trim()); }
  // Standard-Ablauf, wenn der Workshop keinen eigenen hat
  function generischerAblauf(min) {
    if (min <= 60) return [phase_('Begrüßung & Einstieg', 5, true), phase_('Input', 15), phase_('Ausprobieren / Gruppenarbeit', 30), phase_('Abschluss & Feedback', 10, true)];
    var l = [phase_('Begrüßung & Vorstellung', 10, true), phase_('Einstieg / Warm-up', 15), phase_('Input', 25), phase_('Gruppenarbeit / Ausprobieren', 40)];
    if (min >= 105) l.push(phase_('Pause', min >= 180 ? 15 : 10, true, true));
    l.push(phase_('Vertiefung / Umsetzung', 40));
    if (min >= 210) l.push(phase_('Pause', 10, true, true));
    l.push(phase_('Präsentation der Ergebnisse', 20), phase_('Reflexion & Feedback', 10, true));
    return l;
  }
  // Vorlage auf die tatsächliche Dauer bringen: feste Phasen bleiben, die übrigen werden anteilig angepasst (5-Minuten-Schritte)
  function ablaufAnpassen(vorlage, min) {
    var l = (vorlage || []).map(function (x) { return phase_(x.titel, Math.max(0, +x.dauer || 0), x.fest || x.pause, x.pause); });
    if (!l.length || !(min > 0)) return l;
    var fest = 0, flex = 0;
    l.forEach(function (x) { if (x.fest) fest += x.dauer; else flex += x.dauer; });
    var rest = min - fest;
    if (rest <= 0 || flex === 0) {
      // zu kurz: Pausen weglassen, dann alles anteilig
      if (rest <= 0) l = l.filter(function (x) { return !x.pause; });
      var gesamt = l.reduce(function (a, x) { return a + x.dauer; }, 0) || 1;
      l.forEach(function (x) { x.dauer = Math.max(5, Math.round(x.dauer * min / gesamt / 5) * 5); });
    } else {
      l.forEach(function (x) { if (!x.fest) x.dauer = Math.max(5, Math.round(x.dauer * rest / flex / 5) * 5); });
    }
    // Rundungsrest auf die längste anpassbare Phase
    var summe = l.reduce(function (a, x) { return a + x.dauer; }, 0), diff = min - summe;
    if (diff) {
      var ziel = l.filter(function (x) { return !x.pause; }).sort(function (a, b) { return b.dauer - a.dauer; })[0];
      if (ziel && ziel.dauer + diff >= 5) ziel.dauer += diff;
    }
    return l;
  }
  function ablaufVorschlag(workshop, beginn, ende, variante) {
    var min = istZeit(beginn) && istZeit(ende) ? (lokalMs('2000-01-01', ende) - lokalMs('2000-01-01', beginn)) / 60000 : (workshop && workshop.dauer) || 120;
    var gewaehlt = null;
    if (workshop && variante) (workshop.varianten || []).forEach(function (x) { if (x.name === variante) gewaehlt = x.ablauf; });
    var vorlage = gewaehlt && gewaehlt.length ? gewaehlt : workshop && workshop.ablauf && workshop.ablauf.length ? workshop.ablauf : generischerAblauf(min);
    return ablaufAnpassen(vorlage, min);
  }
  // Text „15 Begrüßung“ je Zeile ↔ Liste
  function ablaufAusText(text) {
    var zeilen = String(text || '').split(/\r?\n/).map(function (z) { return z.trim(); }).filter(Boolean), l = [];
    zeilen.slice(0, 30).forEach(function (z, i) {
      var m = z.match(/^(\d{1,3})\s*(?:min\.?|')?\s*[-–:·]?\s*(.+)$/i);
      if (!m) return;
      var titel = m[2].trim().slice(0, 120), pause = istPauseTitel(titel);
      l.push(phase_(titel, Math.min(600, +m[1]), pause, pause));
    });
    if (l.length) { l[0].fest = true; l[l.length - 1].fest = true; }
    return l;
  }
  function ablaufAlsText(l) { return (l || []).map(function (x) { return x.dauer + ' ' + x.titel; }).join('\n'); }
  function ablaufPruefen(l) {
    if (!Array.isArray(l)) return [];
    return l.slice(0, 30).map(function (x) {
      var t = String((x && x.titel) || '').trim().slice(0, 120), dauer = Math.max(0, Math.min(600, parseInt(x && x.dauer, 10) || 0));
      return phase_(t, dauer, x && x.fest, (x && x.pause) || istPauseTitel(t));
    }).filter(function (x) { return x.titel && x.dauer > 0; });
  }
  // Uhrzeiten für die Anzeige
  function ablaufZeiten(t) {
    var start = lokalMs('2000-01-01', t.beginn), out = [];
    (t.ablauf || []).forEach(function (x) { out.push({ von: zeitVon(start), bis: zeitVon(start + x.dauer * 60000), titel: x.titel, dauer: x.dauer, pause: x.pause }); start += x.dauer * 60000; });
    return out;
  }

  /* ---------- Workshop-Vorlagen (aus den InnoSchool-Folien 2026) ---------- */
  // Abschnitte mit „# Name“ sind Schwerpunkte (Varianten), zwischen denen man beim Termin wählt.
  var WORKSHOP_VORLAGEN = [
    { key: 'is-000', name: 'Ideenfindung (Muster-Workshop)', dauer: 150, bedarf: 2,
      beschreibung: 'Allgemeiner Kreativ-Workshop (KREA) mit 6-3-5. Folien: 000 Musterideenfindung Workshop.',
      packliste: '6-3-5-Bögen, Flipchart-Papier (1 pro Gruppe), Flip-Marker für die Punktebewertung, Laptop + Adapter, Sackerl aufgefüllt',
      text: '10 Begrüßung & Vorstellung\n20 Theorie: Innovation, Kreativität, Killerphrasen, vier goldene Regeln\n15 Warm-up: Kerzen-Rätsel\n35 Ideenfindung mit 6-3-5 (6 Runden à 5 Min.)\n15 Pause\n15 Punktebewertung (Dotmocracy) – Top 3 wählen\n20 Konzept am Flipchart: Name, Skizze, Zielgruppe, USP\n15 Ideenpräsentation (max. 5 Min. pro Gruppe)\n5 Abschluss & Studium an der FH CAMPUS 02' },
    { key: 'is-001', name: 'Junior Company Ideation', dauer: 180, bedarf: 2,
      beschreibung: 'Ideenfindung für die Junior Company: realistisch, in wenigen Wochen umsetzbar, verkaufbar, einzigartig. Folien: 001 Junior Company-Ideation 2026 (auch auf Englisch).',
      packliste: '4 Flipcharts für Brainwalking + 1 pro Gruppe, Flip-Marker, leere Moderationskärtchen, Re:Frame-Karten (falls vorhanden), Kahoot „Innoschool Workshop“, Belohnung (Campus-Marker oder Süßes), Laptop + Adapter, Sackerl aufgefüllt',
      text: '10 Begrüßung & Junior Company vorstellen\n20 Theorie: Innovation, Kreativität, Killerphrasen (mit Kahoot)\n10 Warm-up: Farbwörter (optional Re:Frame-Karten)\n5 Was eine Junior-Company-Idee braucht\n30 Ideenfindung 1 – Brainwalking (4 Stationen)\n30 Ideenfindung 2 – Methode à la Karten\n10 Pause\n15 Clustern & bewerten (3 Punkte pro Person)\n25 Konzept am Flipchart: Name, Skizze, Eigenschaften, Zielgruppe, USP\n20 Ideenpräsentation (max. 5 Min. pro Gruppe)\n5 Abschluss & Studium an der FH CAMPUS 02' },
    { key: 'is-002', name: 'Junior Company Weiterentwicklung', dauer: 180, bedarf: 2,
      beschreibung: 'Zweiter Termin mit derselben Klasse (Ideation Advanced): die Idee steht schon und wird weiterentwickelt. Theorie-Folien nur zeigen, wenn die Klasse den ersten Teil nicht hatte. Folien: 002 Junior Company – Weiterentwicklung.',
      packliste: 'Flipchart-Papier, Flip-Marker, Blätter & Stifte, SCAMPER-Vorlage, Ideensteckbriefe, Brainstorming Cards (Crazy Questions), Vorlage Morphologische Matrix, Handy zum Abfotografieren, Sackerl aufgefüllt',
      text: '# Produkt weiterentwickeln\n10 Begrüßung & Ziel des Tages\n15 Elevator Pitch reloaded (60 Sek. pro Team + Mini-Feedback)\n10 Killerphrasen-Runde: Einwände vorwegnehmen\n25 Advocatus Diaboli – Kritiker gegen Verkäufer\n35 SCAMPER – Idee gezielt weiterentwickeln\n15 Pause\n25 Ideensteckbrief: Nutzen & Kundenproblem\n15 Optional: Crazy Questions (Brainstorming Cards)\n20 Präsentationen am Flipchart\n10 Feedback & nächste Schritte\n\n# Vision, Mission, Strategie\n10 Begrüßung & Ziel des Tages\n15 Elevator Pitch reloaded + Killerphrasen-Runde\n20 Advocatus Diaboli – Kritiker gegen Verkäufer\n10 Walt-Disney-Methode: Träumer, Realist, Kritiker\n30 Vision (Träumer): Storytelling & Vision Board\n15 Pause\n30 Mission (Realist): Ideensteckbrief & 5–7 To-dos\n25 Strategie (Kritiker): Reverse Brainstorming\n5 Ergebnisse abfotografieren & abspeichern\n15 Präsentationen\n5 Abschluss\n\n# Logo & Marketing\n10 Begrüßung & Ziel des Tages\n15 Elevator Pitch reloaded + Killerphrasen-Runde\n15 Input: Morphologische Matrix (Beispiel Flasche)\n15 Aufwärmen: Krimi mit der Morphologischen Matrix\n45 Morphologische Matrix fürs eigene Produkt & Marketing\n15 Pause\n40 Logo-Entwürfe & Marketing-Ideen\n20 Präsentationen\n5 Abschluss' },
    { key: 'is-003', name: 'Pitch-Training', dauer: 120, bedarf: 2,
      beschreibung: 'Inno-Workshop & Pitch-Training: 2-Minuten-Pitch in 6 Bausteinen, am Ende „2 Minuten – 2 Millionen“ vor der Jury. Die letzten 20 Minuten immer für die Pitches freihalten. Folien: 003 Pitch Training.',
      packliste: 'Moderationskärtchen (6 pro Person), Stoppuhr, Zuckerl/Spielgeld für die Investoren, Handy für Videoaufnahme (optional), Laptop + Adapter',
      text: '5 Begrüßung & Studium Innovationsmanagement\n5 Was ist ein Pitch? (Elevator Pitch)\n10 Körpersprache, Stimme, Inhalt – gemeinsam üben\n10 Quick-Pitch: 60 Sek. ohne Vorbereitung (wenn Zeit)\n10 Der 2-Minuten-Pitch: 6 Bausteine\n10 Pause\n25 6-Karten-Pitch: schreiben & beste Karten wählen\n5 Tipps & Tricks\n20 Finaler Schliff mit Stoppuhr\n20 „2 Minuten – 2 Millionen“: Pitches vor der Jury' },
    { key: 'is-005', name: 'Volksschule: NEU kann man lernen', dauer: 120, bedarf: 2,
      beschreibung: 'Kinder-Workshop „Mit Kreativität zu neuen Ideen“: Kennenlern-Bingo, Querdenk-Übungen und eine eigene Erfindung als Plakat. Folien: 005 KINDER – NEU kann man lernen.',
      packliste: 'Kennenlern-Bingo-Blätter, 30-Circles-Blätter, rosa und grüne Karten, Flipchart-Papier, Bunt- und Filzstifte, Laptop mit Ton (Film-Einstieg)',
      text: '5 Begrüßung & Vorstellung\n20 Kennenlern-Bingo\n10 Film-Einstieg & „Wie kann man eine Kartoffel schälen?“\n10 Kreativität & Innovation, Grundregeln, Killerphrasen\n10 Warm-up: Farbwörter, Sehrätsel, 9-Punkte-Querdenken\n5 30 Circles\n15 Pause\n35 Semantische Intuition: Wortkarten kombinieren, Erfindung als Plakat\n10 Ideenpräsentation' },
    { key: 'is-006', name: 'Diplomarbeit Ideenfindung (Teil 1)', dauer: 180, bedarf: 2,
      beschreibung: 'Ideenfindung für Abschlussarbeiten (Diplomarbeit/VWA). Brainwalking zu Interessen, Kooperationspartnern, Unterrichtsthemen und Trends. Bei großen Gruppen zu dritt fahren. Folien: 006 Diplomarbeitsworkshop Teil 1.',
      packliste: '4 Flipcharts für Brainwalking + 1 pro Gruppe, Flip-Marker, Moderationskärtchen, 6-3-5-Bögen, Laptop + Adapter, Sackerl aufgefüllt',
      text: '10 Begrüßung & Vorstellung\n20 Theorie: Innovation, Kreativität, Killerphrasen, vier goldene Regeln\n30 Ideenfindung 1 – Brainwalking (Interessen, Kooperationspartner, Unterrichtsthemen, Trends)\n35 Ideenfindung 2 – 6-3-5 (6 Runden à 5 Min.)\n15 Pause\n15 Punktebewertung (Dotmocracy) – Top-3-Themen\n30 Visualisierung: Titel, Projektfakten, Kooperationspartner, Logo\n20 Präsentationen\n5 Abschluss & Studium an der FH CAMPUS 02' },
    { key: 'is-007', name: 'Diplomarbeit Weiterentwicklung (Teil 2)', dauer: 210, bedarf: 2,
      beschreibung: 'Vertiefung der Abschlussarbeiten: SCAMPER für die eigene Arbeit, Walt-Disney-Methode mit Forschungsfrage und Meilensteinplan, Cross Pitching als Stresstest. Folien: 007 Diplomarbeitsweiterentwicklungsworkshop.',
      packliste: 'Flipchart-Papier, Flip-Marker, Blätter & Stifte, SCAMPER-Vorlage, Ideensteckbriefe, Vorlage Meilensteinplan, Material fürs Vision Board, Sackerl aufgefüllt',
      text: '10 Begrüßung & Ziel des Tages\n15 Warm-up: Kerzen-Rätsel & „Tal der Tränen“\n20 Imaginäres Brainstorming\n35 SCAMPER & Ideensteckbrief für die eigene Arbeit\n15 Pause\n10 Walt-Disney-Methode: Träumer, Realist, Kritiker\n25 Träumer: Vision Board\n30 Realist: Forschungsfrage, Meilensteinplan, Aufgaben verteilen\n20 Kritiker: Cross Pitching zwischen zwei Gruppen\n20 Visualisierung & Präsentationen\n10 Feedback & Abschluss' },
    { key: 'is-ki', name: 'KI-Workshop', dauer: 150, bedarf: 2,
      beschreibung: '„KI verstehen statt nur benutzen“ (Fabian Köppel): Vortrag mit vielen Live-Vorführungen, 3–4 Unterrichtseinheiten, für die Oberstufe.',
      packliste: 'Laptop mit Internet, Beamer-Adapter, Hotspot als Reserve',
      text: '5 Begrüßung & Vorstellung\n20 Was ist KI überhaupt? Geschichte, Sprachmodell, Trainingsdaten\n15 Welche KIs gibt es? Text, Bild, Musik, Video\n25 Richtig benutzen: Prompts, erfundene Fakten erkennen, Quellen prüfen\n10 Pause\n15 Warum ist Gratis-KI gratis?\n30 Live-Demo: Was KI heute schon kann\n20 Risiken & Kontrolle, Fallbeispiel\n10 Wie geht es weiter? & Fragen' }
  ];
  function nameSchluessel(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9äöüß]+/g, ''); }
  // Workshop-Ablauf als Text mit optionalen Abschnitten „# Name“ ↔ { ablauf, varianten }
  function workshopAblaufAusText(text) {
    var abschnitte = [{ name: '', zeilen: [] }];
    String(text || '').split(/\r?\n/).forEach(function (z) {
      var m = z.trim().match(/^#+\s*(.*)$/);
      if (m) abschnitte.push({ name: m[1].trim().slice(0, 80) || 'Schwerpunkt ' + abschnitte.length, zeilen: [] });
      else abschnitte[abschnitte.length - 1].zeilen.push(z);
    });
    var standard = ablaufAusText(abschnitte[0].zeilen.join('\n')), varianten = [];
    abschnitte.slice(1, 9).forEach(function (a) { var l = ablaufAusText(a.zeilen.join('\n')); if (l.length) varianten.push({ name: a.name, ablauf: l }); });
    return { ablauf: standard.length ? standard : (varianten[0] ? varianten[0].ablauf : []), varianten: varianten, standardEigen: !!standard.length && varianten.length > 0 };
  }
  function workshopAblaufAlsText(w) {
    if (!w) return '';
    var v = w.varianten || [];
    if (!v.length) return ablaufAlsText(w.ablauf);
    return (w.standardEigen ? ablaufAlsText(w.ablauf) + '\n\n' : '') + v.map(function (x) { return '# ' + x.name + '\n' + ablaufAlsText(x.ablauf); }).join('\n\n');
  }
  // Auswahl „Schwerpunkt“ beim Termin: [{ name, ablauf }] – leer, wenn es keine gibt
  function schwerpunkte(w) {
    var v = (w && w.varianten) || [];
    if (!v.length) return [];
    return (w.standardEigen ? [{ name: '', ablauf: w.ablauf }] : []).concat(v);
  }
  function vorlageAlsWorkshop(v) {
    var a = workshopAblaufAusText(v.text);
    return { id: neueId('w'), vorlage: v.key, name: v.name, dauer: v.dauer, bedarf: v.bedarf, beschreibung: v.beschreibung, packliste: v.packliste, ablauf: a.ablauf, varianten: a.varianten, standardEigen: a.standardEigen };
  }
  function fehlendeVorlagen(db) {
    return WORKSHOP_VORLAGEN.filter(function (v) {
      return !db.workshops.some(function (w) { return w.vorlage === v.key || nameSchluessel(w.name) === nameSchluessel(v.name); });
    });
  }

  /* ---------- Datenbank ---------- */
  function standardEinstellungen() {
    return {
      vorrechtStunden: 48,      // Vorrecht der Koordination nach dem Anlegen
      nachfassTage: 7,          // so viele Tage vorher: nochmal an alle, wenn nicht besetzt
      warnTage: 3,              // so viele Tage vorher: Warnung an die Koordination
      erinnerungTage: 2,        // erste Erinnerung an die Besetzten
      vortagUhrzeit: '18:00',   // zweite Erinnerung am Vortag
      appUrl: '',
      koordTel: '',             // Telefonnummer für „Koordination anschreiben"
      honorarSatz: 16,          // € pro Stunde (je Person änderbar)
      honorarKostenstelle: '31610',          // Steiermark
      honorarKostenstelleMarketing: '31540', // außerhalb der Steiermark = Marketing
      honorarStelle: 'Department Innovationsmanagement',
      honorarOrt: 'Graz',
      honorarHeimat: 'Steiermark',
      honorarErinnerungTag: 25  // an diesem Tag: Honorarnote vorbereitet (0 = aus)
    };
  }
  function neueDb() {
    return { version: 2, personen: [], schulen: [], workshops: [], termine: [], projekte: [], material: [],
      nachrichten: [], mitteilungen: [], whatsapp: [], protokoll: [], abwesenheiten: [], ideen: [], ehemalige: {},
      honorarExtra: [], honorarNoten: [], honorarErinnert: {},
      einstellungen: standardEinstellungen() };
  }
  // Ältere Datenstände auf den aktuellen bringen (fehlende Listen, Material mit Versionen → Dateien)
  function normalisieren(db) {
    ['abwesenheiten', 'ideen', 'personen', 'schulen', 'workshops', 'termine', 'projekte', 'material', 'nachrichten', 'mitteilungen', 'whatsapp', 'protokoll', 'honorarExtra', 'honorarNoten']
      .forEach(function (k) { if (!Array.isArray(db[k])) db[k] = []; });
    if (!db.ehemalige || typeof db.ehemalige !== 'object') db.ehemalige = {};
    if (!db.honorarErinnert || typeof db.honorarErinnert !== 'object') db.honorarErinnert = {};
    if (db.einstellungen) { var std0 = standardEinstellungen(); for (var k0 in std0) if (db.einstellungen[k0] === undefined) db.einstellungen[k0] = std0[k0]; }
    db.material.forEach(function (m) {
      if (!Array.isArray(m.dateien)) {
        m.dateien = [];
        (m.versionen || []).forEach(function (v) {
          var nameV = v.datei || v.link || 'Datei', e = null;
          m.dateien.forEach(function (x) { if (x.name === nameV && !!x.link === !!v.link) e = x; });
          if (!e) { e = { id: neueId('d'), name: nameV, link: v.link || '', versionen: [] }; m.dateien.push(e); }
          if (!v.link) e.versionen.push({ nr: e.versionen.length + 1, zeit: v.zeit, wer: v.wer, dateiId: v.dateiId || '', dateiPfad: v.dateiPfad || '', inhalt: v.inhalt || null, notiz: v.notiz || '' });
        });
      }
      delete m.versionen;
      if (m.kategorie === undefined) m.kategorie = '';
    });
    return db;
  }

  function finde(liste, id) { for (var i = 0; i < liste.length; i++) if (liste[i].id === id) return liste[i]; return null; }
  function person(db, id) { return finde(db.personen, id); }
  // Name auch für gelöschte Personen (bleibt in vergangenen Terminen stehen)
  function name(db, id) { var p = person(db, id); return p ? p.name : ((db.ehemalige && db.ehemalige[id]) || 'Ehemalige Person'); }
  function abwesend(db, pid, datum) {
    return (db.abwesenheiten || []).some(function (a) { return a.personId === pid && a.von <= datum && datum <= a.bis; });
  }
  function rang(p) { return p ? (ROLLEN[p.rolle] || 0) : 0; }
  function istKoord(p) { return rang(p) >= 2; }
  function istAdmin(p) { return rang(p) >= 3; }
  function aktive(db) { return db.personen.filter(function (p) { return p.aktiv !== false; }); }

  function schuleName(db, t) { var s = t.schuleId && finde(db.schulen, t.schuleId); return s ? s.name : (t.schuleText || 'Schule offen'); }
  function workshopName(db, t) { var w = t.workshopId && finde(db.workshops, t.workshopId); return w ? w.name : (t.workshopText || 'Workshop'); }
  function terminTitel(db, t) { return workshopName(db, t) + ' – ' + schuleName(db, t); }

  function startMs(t) { return lokalMs(t.datum, t.beginn); }
  function endeMs(t) { return lokalMs(t.datum, t.ende || t.beginn); }
  function phase(t, jetzt) {
    if (t.status === 'abgesagt') return 'abgesagt';
    if (endeMs(t) < jetzt) return 'vorbei';
    if (jetzt < (t.vorrechtBis || 0)) return 'vorrecht';
    return 'offen';
  }
  function besetzung(t) {
    var n = t.teilnehmer.length, frei = Math.max(0, t.bedarf - n);
    return { anzahl: n, bedarf: t.bedarf, frei: frei, status: frei === 0 ? 'besetzt' : (n > 0 ? 'teilweise' : 'offen') };
  }
  function dabei(t, pid) { for (var i = 0; i < t.teilnehmer.length; i++) if (t.teilnehmer[i].personId === pid) return true; return false; }
  function ueberschneidung(db, t, pid) {
    var a = startMs(t), b = endeMs(t);
    for (var i = 0; i < db.termine.length; i++) {
      var o = db.termine[i];
      if (o.id === t.id || o.status === 'abgesagt' || !dabei(o, pid)) continue;
      if (startMs(o) < b && a < endeMs(o)) return o;
    }
    return null;
  }
  // Wer darf sich jetzt eintragen?
  function darfZusagen(db, t, p, jetzt) {
    if (!p || p.aktiv === false) return { ja: false, grund: 'Kein aktives Teammitglied.' };
    var ph = phase(t, jetzt);
    if (ph === 'abgesagt') return { ja: false, grund: 'Der Termin ist abgesagt.' };
    if (ph === 'vorbei') return { ja: false, grund: 'Der Termin ist vorbei.' };
    if (dabei(t, p.id)) return { ja: false, grund: 'Du bist schon eingetragen.' };
    if (besetzung(t).frei === 0) return { ja: false, grund: 'Der Termin ist schon voll besetzt.' };
    if (ph === 'vorrecht' && !p.vorrecht) return { ja: false, grund: 'Die Koordination hat noch Vorrecht bis ' + wannText(t.vorrechtBis) + '.' };
    var u = ueberschneidung(db, t, p.id);
    if (u) return { ja: false, grund: 'Du bist zur selben Zeit schon bei „' + terminTitel(db, u) + '" eingetragen.' };
    return { ja: true };
  }

  /* ---------- Benachrichtigungen ---------- */
  // Jede Mitteilung geht als Handy-Mitteilung (Push) und zusätzlich per E-Mail hinaus; der Server liefert sie aus.
  function melde(T, an, titel, inhalt, terminId, art) {
    var p = person(T.db, an);
    if (!p || p.aktiv === false) return;
    T.db.mitteilungen.push({ id: neueId('m'), zeit: T.jetzt, an: an, titel: titel, text: inhalt, terminId: terminId || null,
      art: art || 'info', gelesen: false, push: 'offen', mail: p.email ? 'offen' : 'keine Adresse' });
    T.neu.push({ an: an, titel: titel });
  }
  function meldeKoord(T, titel, inhalt, terminId, art, ausser) {
    aktive(T.db).forEach(function (p) { if (istKoord(p) && p.id !== ausser) melde(T, p.id, titel, inhalt, terminId, art); });
  }
  function whatsapp(T, terminId, art, inhalt) {
    // Für denselben Termin ersetzt eine neue Gruppennachricht eine noch nicht gesendete ältere
    T.db.whatsapp = T.db.whatsapp.filter(function (w) { return !(w.terminId && w.terminId === terminId && !w.erledigt); });
    T.db.whatsapp.push({ id: neueId('w'), zeit: T.jetzt, terminId: terminId || null, art: art, text: inhalt, erledigt: false });
  }
  function protokoll(T, inhalt, terminId) {
    var p = person(T.db, T.wer);
    T.db.protokoll.push({ zeit: T.jetzt, wer: p ? p.name : 'Automatik', text: inhalt, terminId: terminId || null });
  }
  function terminLink(db, t) { return (db.einstellungen.appUrl || '') + '#/t/' + t.id; }
  function terminKurz(db, t) {
    var b = besetzung(t);
    return workshopName(db, t) + '\n' + datumLang(t.datum) + ', ' + t.beginn + '–' + t.ende + '\n' + schuleName(db, t) +
      (t.klasse ? ' (' + t.klasse + ')' : '') + '\n' + (b.frei === 1 ? 'Noch 1 Person gesucht' : 'Noch ' + b.frei + ' Personen gesucht');
  }

  // Termin wird für alle geöffnet: alle, die noch nicht dabei sind, bekommen eine Mitteilung, die Gruppennachricht wird vorbereitet
  function oeffnen(T, t, anlass) {
    t.geoeffnetGemeldet = true;
    var b = besetzung(t);
    if (b.frei === 0) return;
    aktive(T.db).forEach(function (p) {
      if (!dabei(t, p.id) && !ueberschneidung(T.db, t, p.id) && !abwesend(T.db, p.id, t.datum))
        melde(T, p.id, 'Neuer offener Termin', terminKurz(T.db, t), t.id, 'offen');
    });
    whatsapp(T, t.id, anlass || 'offen', (anlass === 'ersatz' ? 'Ersatz gesucht' : 'Neuer Termin') + '\n\n' + terminKurz(T.db, t) +
      '\n\nWer Zeit hat: ' + terminLink(T.db, t));
  }

  /* ---------- Aktionen ---------- */
  var AKTIONEN = {};
  function nurKoord(T) { if (!istKoord(person(T.db, T.wer))) throw Fehler('Nur für die Koordination.', 403); }
  function nurAdmin(T) { if (!istAdmin(person(T.db, T.wer))) throw Fehler('Nur für Admins.', 403); }
  function termin(T, id) { var t = finde(T.db.termine, id); if (!t) throw Fehler('Termin nicht gefunden.', 404); return t; }

  AKTIONEN['termin.speichern'] = function (T, d) {
    nurKoord(T);
    var neu = !d.id, t = neu ? { id: neueId('t'), teilnehmer: [], status: 'geplant', erstellt: T.jetzt, fahrerId: null } : termin(T, d.id);
    if (!istDatum(d.datum)) throw Fehler('Bitte ein gültiges Datum wählen.');
    if (!istZeit(d.beginn) || !istZeit(d.ende)) throw Fehler('Bitte Beginn und Ende angeben.');
    if (d.ende <= d.beginn) throw Fehler('Das Ende muss nach dem Beginn liegen.');
    var bedarf = parseInt(d.bedarf, 10);
    if (!(bedarf >= 1 && bedarf <= 10)) throw Fehler('Personenzahl zwischen 1 und 10.');
    if (bedarf < t.teilnehmer.length) throw Fehler('Es sind schon ' + t.teilnehmer.length + ' Personen eingetragen. Bitte zuerst jemanden austragen.');
    t.workshopId = d.workshopId && finde(T.db.workshops, d.workshopId) ? d.workshopId : null;
    t.workshopText = t.workshopId ? '' : text(d.workshopText, 120);
    if (!t.workshopId && !t.workshopText) throw Fehler('Bitte einen Workshop wählen oder eintragen.');
    t.schuleId = d.schuleId && finde(T.db.schulen, d.schuleId) ? d.schuleId : null;
    t.schuleText = t.schuleId ? '' : text(d.schuleText, 160);
    if (!t.schuleId && !t.schuleText) throw Fehler('Bitte eine Schule wählen oder eintragen.');
    var zeitGeaendert = !neu && (t.datum !== d.datum || t.beginn !== d.beginn || t.ende !== d.ende);
    t.datum = d.datum; t.beginn = d.beginn; t.ende = d.ende; t.bedarf = bedarf;
    t.adresse = text(d.adresse, 200); t.klasse = text(d.klasse, 80);
    t.ort = text(d.ort, 80); t.thema = text(d.thema, 200); t.schueler = text(d.schueler, 20); t.packliste = text(d.packliste, 1000);
    if (d.variante !== undefined) t.variante = text(d.variante, 80);
    if (d.bundesland !== undefined) t.bundesland = BUNDESLAENDER.indexOf(d.bundesland) >= 0 ? d.bundesland : '';
    if (d.ablauf !== undefined) t.ablauf = ablaufPruefen(d.ablauf);
    if (d.aufbau !== undefined) { var ab = parseInt(d.aufbau, 10); t.aufbau = ab >= 0 && ab <= 240 ? ab : 30; }
    t.kontaktName = text(d.kontaktName, 100); t.kontaktTel = text(d.kontaktTel, 40); t.kontaktMail = text(d.kontaktMail, 120);
    t.auto = AUTOS[d.auto] ? d.auto : 'kein';
    if (t.auto === 'kein') t.fahrerId = null;
    t.autoVon = t.auto !== 'kein' && istZeit(d.autoVon) ? d.autoVon : '';
    t.autoBis = t.auto !== 'kein' && istZeit(d.autoBis) ? d.autoBis : '';
    if (t.autoVon && t.autoBis && t.autoBis <= t.autoVon) throw Fehler('Die Autoreservierung muss nach dem Beginn enden.');
    t.treffpunkt = text(d.treffpunkt, 200); t.notiz = text(d.notiz, 2000);
    if (neu && d.ideeId) {
      var idee = finde(T.db.ideen, d.ideeId);
      if (idee) { idee.status = 'erledigt'; idee.terminId = t.id; }
    }
    if (neu) {
      t.vorrechtBis = d.sofortFrei ? T.jetzt : T.jetzt + T.db.einstellungen.vorrechtStunden * STUNDE;
      T.db.termine.push(t);
      protokoll(T, 'Termin angelegt' + (d.sofortFrei ? ' und sofort für alle geöffnet' : ''), t.id);
      if (d.sofortFrei) oeffnen(T, t);
      else aktive(T.db).forEach(function (p) {
        if (p.vorrecht && p.id !== T.wer && !abwesend(T.db, p.id, t.datum)) melde(T, p.id, 'Neuer Termin – dein Vorrecht', terminKurz(T.db, t) + '\nVorrecht bis ' + wannText(t.vorrechtBis), t.id, 'vorrecht');
      });
    } else {
      protokoll(T, 'Termin geändert', t.id);
      if (zeitGeaendert) {
        t.erinnert = {}; t.gewarnt = false; t.nachgefasst = false;
        t.teilnehmer.forEach(function (x) { melde(T, x.personId, 'Termin verschoben', terminKurz(T.db, t), t.id, 'aenderung'); });
      }
    }
    return { id: t.id };
  };

  AKTIONEN['termin.zusagen'] = function (T, d) {
    var t = termin(T, d.id), p = person(T.db, T.wer), ok = darfZusagen(T.db, t, p, T.jetzt);
    if (!ok.ja) throw Fehler(ok.grund, 409);
    t.teilnehmer.push({ personId: p.id, zeit: T.jetzt });
    protokoll(T, p.name + ' hat zugesagt', t.id);
    var b = besetzung(t);
    if (b.frei === 0) {
      meldeKoord(T, 'Termin besetzt', terminTitel(T.db, t) + ', ' + datumKurz(t.datum) + ': ' + namen(T.db, t), t.id, 'besetzt', p.id);
      T.db.whatsapp = T.db.whatsapp.filter(function (w) { return w.terminId !== t.id || w.erledigt; });
    }
    return { besetzt: b.frei === 0 };
  };

  AKTIONEN['termin.abmelden'] = function (T, d) {
    var t = termin(T, d.id), p = person(T.db, T.wer);
    if (!dabei(t, p.id)) throw Fehler('Du bist bei diesem Termin nicht eingetragen.');
    if (phase(t, T.jetzt) === 'vorbei') throw Fehler('Der Termin ist vorbei.');
    entfernen(T, t, p.id, p.name + ' hat sich abgemeldet' + (d.grund ? ': ' + text(d.grund, 300) : ''));
    return { ok: true };
  };

  function entfernen(T, t, pid, logText) {
    var war = besetzung(t).frei === 0;
    t.teilnehmer = t.teilnehmer.filter(function (x) { return x.personId !== pid; });
    if (t.fahrerId === pid) t.fahrerId = null;
    if (t.leadId === pid) t.leadId = null;
    protokoll(T, logText, t.id);
    meldeKoord(T, 'Abmeldung', logText + ' – ' + terminTitel(T.db, t) + ', ' + datumKurz(t.datum), t.id, 'abmeldung', T.wer);
    // Kurzfristig wieder frei → gleich Ersatz suchen
    if (phase(t, T.jetzt) === 'offen' && startMs(t) - T.jetzt < T.db.einstellungen.nachfassTage * TAG) oeffnen(T, t, 'ersatz');
    else if (war && phase(t, T.jetzt) === 'offen') whatsapp(T, t.id, 'ersatz', 'Ersatz gesucht\n\n' + terminKurz(T.db, t) + '\n\nWer Zeit hat: ' + terminLink(T.db, t));
  }

  AKTIONEN['termin.eintragen'] = function (T, d) {
    nurKoord(T);
    var t = termin(T, d.id), p = person(T.db, d.personId);
    if (!p || p.aktiv === false) throw Fehler('Person nicht gefunden.');
    if (dabei(t, p.id)) throw Fehler(p.name + ' ist schon eingetragen.');
    if (besetzung(t).frei === 0) throw Fehler('Der Termin ist schon voll. Bitte zuerst die Personenzahl erhöhen.', 409);
    var u = ueberschneidung(T.db, t, p.id);
    if (u) throw Fehler(p.name + ' ist zur selben Zeit schon bei „' + terminTitel(T.db, u) + '" eingetragen.', 409);
    t.teilnehmer.push({ personId: p.id, zeit: T.jetzt, durch: T.wer });
    protokoll(T, p.name + ' eingetragen', t.id);
    if (p.id !== T.wer) melde(T, p.id, 'Du bist eingetragen', terminKurz(T.db, t).split('\nNoch')[0], t.id, 'eingetragen');
    return { ok: true };
  };

  AKTIONEN['termin.austragen'] = function (T, d) {
    nurKoord(T);
    var t = termin(T, d.id), p = person(T.db, d.personId);
    if (!p || !dabei(t, p.id)) throw Fehler('Diese Person ist nicht eingetragen.');
    entfernen(T, t, p.id, p.name + ' ausgetragen');
    if (p.id !== T.wer) melde(T, p.id, 'Du wurdest ausgetragen', terminTitel(T.db, t) + ', ' + datumKurz(t.datum), t.id, 'aenderung');
    return { ok: true };
  };

  AKTIONEN['termin.fahrer'] = function (T, d) {
    var t = termin(T, d.id), ich = person(T.db, T.wer), pid = d.personId || null;
    if (t.auto === 'kein') throw Fehler('Für diesen Termin ist kein Auto vorgesehen.');
    if (!istKoord(ich)) {
      // Teammitglieder dürfen sich selbst als Fahrer melden, wenn noch niemand fährt, oder sich wieder austragen
      if (pid && (pid !== ich.id || t.fahrerId)) throw Fehler('Es fährt schon jemand.', 409);
      if (!pid && t.fahrerId !== ich.id) throw Fehler('Nur die Koordination kann den Fahrer ändern.', 403);
    }
    if (pid && !dabei(t, pid)) throw Fehler('Fahrer muss beim Termin eingetragen sein.');
    t.fahrerId = pid;
    protokoll(T, pid ? 'Fahrer: ' + person(T.db, pid).name : 'Fahrer entfernt', t.id);
    if (pid && pid !== T.wer) melde(T, pid, 'Du fährst', terminTitel(T.db, t) + ', ' + datumKurz(t.datum) + ' – ' + AUTOS[t.auto], t.id, 'fahrer');
    return { ok: true };
  };

  AKTIONEN['termin.lead'] = function (T, d) {
    var t = termin(T, d.id), ich = person(T.db, T.wer), pid = d.personId || null;
    if (!istKoord(ich)) {
      if (pid && (pid !== ich.id || t.leadId)) throw Fehler('Die Leitung hat schon jemand übernommen.', 409);
      if (!pid && t.leadId !== ich.id) throw Fehler('Nur die Koordination kann die Leitung ändern.', 403);
    }
    if (pid && !dabei(t, pid)) throw Fehler('Die Leitung muss beim Termin eingetragen sein.');
    t.leadId = pid;
    protokoll(T, pid ? 'Lead: ' + person(T.db, pid).name : 'Lead entfernt', t.id);
    if (pid && pid !== T.wer) melde(T, pid, 'Du hast die Leitung', terminTitel(T.db, t) + ', ' + datumKurz(t.datum), t.id, 'lead');
    return { ok: true };
  };

  AKTIONEN['termin.freigeben'] = function (T, d) {
    nurKoord(T);
    var t = termin(T, d.id);
    if (phase(t, T.jetzt) !== 'vorrecht') throw Fehler('Der Termin ist schon für alle offen.');
    t.vorrechtBis = T.jetzt;
    protokoll(T, 'Vorrecht vorzeitig beendet – für alle offen', t.id);
    oeffnen(T, t);
    return { ok: true };
  };

  AKTIONEN['termin.absagen'] = function (T, d) {
    nurKoord(T);
    var t = termin(T, d.id);
    if (t.status === 'abgesagt') throw Fehler('Der Termin ist schon abgesagt.');
    t.status = 'abgesagt';
    protokoll(T, 'Termin abgesagt' + (d.grund ? ': ' + text(d.grund, 300) : ''), t.id);
    t.teilnehmer.forEach(function (x) { if (x.personId !== T.wer) melde(T, x.personId, 'Termin abgesagt', terminTitel(T.db, t) + ', ' + datumKurz(t.datum) + (d.grund ? '\n' + text(d.grund, 300) : ''), t.id, 'abgesagt'); });
    T.db.whatsapp = T.db.whatsapp.filter(function (w) { return w.terminId !== t.id || w.erledigt; });
    return { ok: true };
  };
  AKTIONEN['termin.reaktivieren'] = function (T, d) {
    nurKoord(T);
    var t = termin(T, d.id);
    if (t.status !== 'abgesagt') throw Fehler('Der Termin ist nicht abgesagt.');
    t.status = 'geplant';
    protokoll(T, 'Termin wieder aktiviert', t.id);
    t.teilnehmer.forEach(function (x) { melde(T, x.personId, 'Termin findet doch statt', terminKurz(T.db, t).split('\nNoch')[0], t.id, 'aenderung'); });
    return { ok: true };
  };
  AKTIONEN['termin.loeschen'] = function (T, d) {
    nurKoord(T);
    var t = termin(T, d.id);
    if (t.status !== 'abgesagt' && t.teilnehmer.length && phase(t, T.jetzt) !== 'vorbei') throw Fehler('Bitte den Termin zuerst absagen, damit alle Bescheid bekommen.');
    T.db.termine = T.db.termine.filter(function (x) { return x.id !== t.id; });
    T.db.whatsapp = T.db.whatsapp.filter(function (w) { return w.terminId !== t.id; });
    protokoll(T, 'Termin gelöscht: ' + terminTitel(T.db, t) + ', ' + datumKurz(t.datum));
    return { ok: true };
  };

  /* Personen und persönliche Links */
  AKTIONEN['person.speichern'] = function (T, d) {
    nurKoord(T);
    var ich = person(T.db, T.wer), neu = !d.id, p = neu ? { id: neueId('p'), token: zufall(24), aktiv: true, erstellt: T.jetzt } : person(T.db, d.id);
    if (!p) throw Fehler('Person nicht gefunden.', 404);
    var name = text(d.name, 80);
    if (!name) throw Fehler('Bitte einen Namen eingeben.');
    var rolle = ROLLEN[d.rolle] ? d.rolle : 'team';
    if (rolle === 'admin' && !istAdmin(ich)) throw Fehler('Nur Admins können Admins anlegen.', 403);
    if (!neu && p.rolle === 'admin' && !istAdmin(ich)) throw Fehler('Admins können nur von Admins bearbeitet werden.', 403);
    var mail = text(d.email, 120);
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw Fehler('Die E-Mail-Adresse sieht nicht richtig aus.');
    if (!neu && p.id === T.wer && rang({ rolle: rolle }) < rang(p)) throw Fehler('Du kannst dir die eigenen Rechte nicht wegnehmen.');
    p.name = name; p.tel = text(d.tel, 40); p.email = mail; p.rolle = rolle;
    p.vorrecht = !!d.vorrecht;
    if (d.honorarSatz !== undefined) { var hs = betrag(d.honorarSatz); if (hs) p.honorarSatz = hs; else delete p.honorarSatz; }
    if (d.aktiv === false && p.id === T.wer) throw Fehler('Du kannst dich nicht selbst deaktivieren.');
    if (d.aktiv !== undefined) p.aktiv = d.aktiv !== false;
    if (neu) T.db.personen.push(p);
    protokoll(T, (neu ? 'Person angelegt: ' : 'Person geändert: ') + p.name);
    return { id: p.id };
  };
  function kommendeEinsaetze(db, pid, jetzt) {
    return db.termine.filter(function (t) { return dabei(t, pid) && t.status !== 'abgesagt' && endeMs(t) >= jetzt; });
  }
  AKTIONEN['person.loeschen'] = function (T, d) {
    nurKoord(T);
    var ich = person(T.db, T.wer), p = person(T.db, d.id);
    if (!p) throw Fehler('Person nicht gefunden.', 404);
    if (p.id === T.wer) throw Fehler('Du kannst dich nicht selbst löschen.');
    if (p.rolle === 'admin' && !istAdmin(ich)) throw Fehler('Admins können nur von Admins gelöscht werden.', 403);
    if (p.rolle === 'admin' && T.db.personen.filter(function (x) { return x.rolle === 'admin' && x.aktiv !== false; }).length < 2) throw Fehler('Es muss mindestens einen Admin geben.');
    var kommend = kommendeEinsaetze(T.db, p.id, T.jetzt);
    if (kommend.length && !d.austragen) throw Fehler(p.name + ' ist noch bei ' + kommend.length + (kommend.length === 1 ? ' kommendem Termin' : ' kommenden Terminen') + ' eingetragen.', 409);
    kommend.forEach(function (t) { entfernen(T, t, p.id, p.name + ' ausgetragen (Person gelöscht)'); });
    T.db.ehemalige[p.id] = p.name;
    T.db.personen = T.db.personen.filter(function (x) { return x.id !== p.id; });
    T.db.abwesenheiten = T.db.abwesenheiten.filter(function (a) { return a.personId !== p.id; });
    T.db.mitteilungen = T.db.mitteilungen.filter(function (m) { return m.an !== p.id; });
    T.db.projekte.forEach(function (pr) {
      pr.verantwortlich = (pr.verantwortlich || []).filter(function (x) { return x !== p.id; });
      pr.aufgaben.forEach(function (a) { if (a.zustaendig === p.id) a.zustaendig = null; });
    });
    protokoll(T, 'Person gelöscht: ' + p.name + (kommend.length ? ' (aus ' + kommend.length + ' Terminen ausgetragen)' : ''));
    return { ok: true, ausgetragen: kommend.length };
  };

  /* Abwesenheiten */
  AKTIONEN['abwesenheit.speichern'] = function (T, d) {
    var ich = person(T.db, T.wer), pid = istKoord(ich) && d.personId ? d.personId : T.wer;
    if (!person(T.db, pid)) throw Fehler('Person nicht gefunden.', 404);
    if (!istDatum(d.von) || !istDatum(d.bis || d.von)) throw Fehler('Bitte gültige Daten wählen.');
    var bis = d.bis || d.von;
    if (bis < d.von) throw Fehler('„Bis“ muss nach „Von“ liegen.');
    if (lokalMs(bis, '12:00') - lokalMs(d.von, '12:00') > 366 * TAG) throw Fehler('Höchstens ein Jahr am Stück.');
    var a = d.id ? finde(T.db.abwesenheiten, d.id) : { id: neueId('ab'), personId: pid };
    if (!a) throw Fehler('Eintrag nicht gefunden.', 404);
    if (a.personId !== T.wer && !istKoord(ich)) throw Fehler('Nur eigene Abwesenheiten.', 403);
    a.von = d.von; a.bis = bis; a.notiz = text(d.notiz, 120);
    if (!d.id) T.db.abwesenheiten.push(a);
    var kollision = kommendeEinsaetze(T.db, a.personId, T.jetzt).filter(function (t) { return a.von <= t.datum && t.datum <= a.bis; });
    if (kollision.length && a.personId === T.wer) meldeKoord(T, 'Abwesend trotz Einsatz', name(T.db, a.personId) + ' ist abwesend, aber eingetragen: ' + kollision.map(function (t) { return terminTitel(T.db, t) + ', ' + datumKurz(t.datum); }).join('; '), kollision[0].id, 'warnung');
    return { id: a.id, kollision: kollision.length };
  };
  AKTIONEN['abwesenheit.loeschen'] = function (T, d) {
    var a = finde(T.db.abwesenheiten, d.id), ich = person(T.db, T.wer);
    if (!a) throw Fehler('Eintrag nicht gefunden.', 404);
    if (a.personId !== T.wer && !istKoord(ich)) throw Fehler('Nur eigene Abwesenheiten.', 403);
    T.db.abwesenheiten = T.db.abwesenheiten.filter(function (x) { return x.id !== a.id; });
    return { ok: true };
  };

  /* Ideen / Pipeline */
  AKTIONEN['idee.speichern'] = function (T, d) {
    nurKoord(T);
    var i = d.id ? finde(T.db.ideen, d.id) : { id: neueId('i'), erstellt: T.jetzt, status: 'offen' };
    if (!i) throw Fehler('Idee nicht gefunden.', 404);
    i.titel = text(d.titel, 160); if (!i.titel) throw Fehler('Bitte eintragen, worum es geht.');
    i.ort = text(d.ort, 80); i.auto = text(d.auto, 20); i.zusatz = text(d.zusatz, 500);
    if (d.status === 'erledigt' || d.status === 'offen') i.status = d.status;
    if (!d.id) T.db.ideen.push(i);
    return { id: i.id };
  };
  AKTIONEN['idee.loeschen'] = function (T, d) {
    nurKoord(T);
    T.db.ideen = T.db.ideen.filter(function (x) { return x.id !== d.id; });
    return { ok: true };
  };

  AKTIONEN['person.neuerLink'] = function (T, d) {
    nurKoord(T);
    var p = person(T.db, d.id);
    if (!p) throw Fehler('Person nicht gefunden.', 404);
    p.token = zufall(24);
    protokoll(T, 'Neuer persönlicher Link für ' + p.name + ' (alter Link ungültig)');
    return { token: p.token };
  };
  AKTIONEN['person.einstellungen'] = function (T, d) {
    var p = person(T.db, T.wer);
    if (d.email !== undefined) {
      var mail = text(d.email, 120);
      if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) throw Fehler('Die E-Mail-Adresse sieht nicht richtig aus.');
      p.email = mail;
    }
    if (d.tel !== undefined) p.tel = text(d.tel, 40);
    if (d.push !== undefined) p.push = !!d.push;
    return { ok: true };
  };

  /* Listen: Schulen und Workshops */
  AKTIONEN['schule.speichern'] = function (T, d) {
    nurKoord(T);
    var s = d.id ? finde(T.db.schulen, d.id) : { id: neueId('s') };
    if (!s) throw Fehler('Schule nicht gefunden.', 404);
    s.name = text(d.name, 160); if (!s.name) throw Fehler('Bitte einen Namen eingeben.');
    s.adresse = text(d.adresse, 200); s.ort = text(d.ort, 80); s.kontaktName = text(d.kontaktName, 100); s.kontaktTel = text(d.kontaktTel, 40);
    s.kontaktMail = text(d.kontaktMail, 120); s.notiz = text(d.notiz, 1000);
    if (d.bundesland !== undefined) s.bundesland = BUNDESLAENDER.indexOf(d.bundesland) >= 0 ? d.bundesland : '';
    if (!d.id) T.db.schulen.push(s);
    return { id: s.id };
  };
  AKTIONEN['schule.loeschen'] = function (T, d) {
    nurKoord(T);
    var s = finde(T.db.schulen, d.id); if (!s) throw Fehler('Schule nicht gefunden.', 404);
    // Termine behalten den Namen als Text
    T.db.termine.forEach(function (t) { if (t.schuleId === s.id) { t.schuleId = null; t.schuleText = s.name; } });
    T.db.schulen = T.db.schulen.filter(function (x) { return x.id !== s.id; });
    return { ok: true };
  };
  AKTIONEN['workshop.speichern'] = function (T, d) {
    nurKoord(T);
    var w = d.id ? finde(T.db.workshops, d.id) : { id: neueId('w') };
    if (!w) throw Fehler('Workshop nicht gefunden.', 404);
    w.name = text(d.name, 120); if (!w.name) throw Fehler('Bitte einen Namen eingeben.');
    var dauer = parseInt(d.dauer, 10), bedarf = parseInt(d.bedarf, 10);
    w.dauer = dauer > 0 && dauer <= 600 ? dauer : 120;
    w.bedarf = bedarf >= 1 && bedarf <= 10 ? bedarf : 2;
    w.beschreibung = text(d.beschreibung, 2000);
    w.packliste = text(d.packliste, 1000);
    if (d.ablaufText !== undefined) { var wa = workshopAblaufAusText(d.ablaufText); w.ablauf = wa.ablauf; w.varianten = wa.varianten; w.standardEigen = wa.standardEigen; }
    if (!d.id) T.db.workshops.push(w);
    return { id: w.id };
  };
  // Workshops aus den InnoSchool-Folien übernehmen (nur fehlende, vorhandene bleiben unverändert)
  AKTIONEN['workshop.vorlagen'] = function (T, d) {
    nurKoord(T);
    var neu = fehlendeVorlagen(T.db).filter(function (v) { return !d.keys || d.keys.indexOf(v.key) >= 0; });
    neu.forEach(function (v) { T.db.workshops.push(vorlageAlsWorkshop(v)); });
    if (neu.length) protokoll(T, neu.length + (neu.length === 1 ? ' Workshop' : ' Workshops') + ' aus den InnoSchool-Folien übernommen');
    return { neu: neu.length };
  };
  AKTIONEN['workshop.loeschen'] = function (T, d) {
    nurKoord(T);
    var w = finde(T.db.workshops, d.id); if (!w) throw Fehler('Workshop nicht gefunden.', 404);
    T.db.termine.forEach(function (t) { if (t.workshopId === w.id) { t.workshopId = null; t.workshopText = w.name; } });
    T.db.workshops = T.db.workshops.filter(function (x) { return x.id !== w.id; });
    T.db.material.forEach(function (m) { m.workshopIds = (m.workshopIds || []).filter(function (x) { return x !== w.id; }); });
    return { ok: true };
  };

  /* Projekte und Aufgaben */
  AKTIONEN['projekt.speichern'] = function (T, d) {
    nurKoord(T);
    var p = d.id ? finde(T.db.projekte, d.id) : { id: neueId('pr'), aufgaben: [], erstellt: T.jetzt, status: 'aktiv' };
    if (!p) throw Fehler('Projekt nicht gefunden.', 404);
    p.name = text(d.name, 120); if (!p.name) throw Fehler('Bitte einen Namen eingeben.');
    p.beschreibung = text(d.beschreibung, 2000);
    p.status = d.status === 'abgeschlossen' ? 'abgeschlossen' : 'aktiv';
    p.stand = text(d.stand, 120); p.bezirk = text(d.bezirk, 120);
    p.verantwortlich = (d.verantwortlich || []).filter(function (id) { return person(T.db, id); });
    if (!d.id) T.db.projekte.push(p);
    return { id: p.id };
  };
  AKTIONEN['projekt.loeschen'] = function (T, d) {
    nurKoord(T);
    T.db.projekte = T.db.projekte.filter(function (x) { return x.id !== d.id; });
    return { ok: true };
  };
  function projekt(T, id) { var p = finde(T.db.projekte, id); if (!p) throw Fehler('Projekt nicht gefunden.', 404); return p; }
  AKTIONEN['aufgabe.speichern'] = function (T, d) {
    nurKoord(T);
    var pr = projekt(T, d.projektId), a = d.id ? finde(pr.aufgaben, d.id) : { id: neueId('a'), erledigt: false };
    if (!a) throw Fehler('Aufgabe nicht gefunden.', 404);
    a.titel = text(d.titel, 200); if (!a.titel) throw Fehler('Bitte einen Titel eingeben.');
    a.zustaendig = d.zustaendig && person(T.db, d.zustaendig) ? d.zustaendig : null;
    a.faellig = istDatum(d.faellig) ? d.faellig : '';
    if (!d.id) {
      pr.aufgaben.push(a);
      if (a.zustaendig && a.zustaendig !== T.wer) melde(T, a.zustaendig, 'Neue Aufgabe', pr.name + ': ' + a.titel + (a.faellig ? ' (bis ' + datumKurz(a.faellig) + ')' : ''), null, 'aufgabe');
    }
    return { id: a.id };
  };
  AKTIONEN['aufgabe.erledigt'] = function (T, d) {
    var pr = projekt(T, d.projektId), a = finde(pr.aufgaben, d.id), ich = person(T.db, T.wer);
    if (!a) throw Fehler('Aufgabe nicht gefunden.', 404);
    if (!istKoord(ich) && a.zustaendig !== ich.id) throw Fehler('Nur die zuständige Person oder die Koordination.', 403);
    a.erledigt = !!d.erledigt;
    return { ok: true };
  };
  AKTIONEN['aufgabe.loeschen'] = function (T, d) {
    nurKoord(T);
    var pr = projekt(T, d.projektId);
    pr.aufgaben = pr.aufgaben.filter(function (x) { return x.id !== d.id; });
    return { ok: true };
  };

  /* Materialbibliothek: mehrere Dateien je Material, gleicher Dateiname = neue Version */
  AKTIONEN['material.speichern'] = function (T, d) {
    nurKoord(T);
    var m = d.id ? finde(T.db.material, d.id) : { id: neueId('mt'), dateien: [], erstellt: T.jetzt };
    if (!m) throw Fehler('Material nicht gefunden.', 404);
    m.name = text(d.name, 160); if (!m.name) throw Fehler('Bitte einen Namen eingeben.');
    m.beschreibung = text(d.beschreibung, 1000); m.kategorie = text(d.kategorie, 60);
    m.workshopIds = (d.workshopIds || []).filter(function (id) { return finde(T.db.workshops, id); });
    if (!d.id) T.db.material.push(m);
    return { id: m.id };
  };
  AKTIONEN['material.datei'] = function (T, d) {
    nurKoord(T);
    var m = finde(T.db.material, d.id); if (!m) throw Fehler('Material nicht gefunden.', 404);
    var datei = text(d.datei, 200), link = text(d.link, 500);
    if (!datei && !link) throw Fehler('Bitte eine Datei wählen oder einen Link angeben.');
    if (link && !/^https?:\/\//.test(link)) throw Fehler('Der Link muss mit https:// beginnen.');
    if (link) {
      m.dateien.push({ id: neueId('d'), name: text(d.titel, 160) || link.replace(/^https?:\/\//, '').slice(0, 60), link: link, versionen: [], zeit: T.jetzt, wer: name(T.db, T.wer) });
      return { ok: true };
    }
    var inhalt = typeof d.inhalt === 'string' && d.inhalt.indexOf('data:') === 0 && d.inhalt.length < 2100000 ? d.inhalt : null;
    var e = null;
    m.dateien.forEach(function (x) { if (!x.link && x.name.toLowerCase() === datei.toLowerCase()) e = x; });
    if (!e) { e = { id: neueId('d'), name: datei, link: '', versionen: [] }; m.dateien.push(e); }
    e.versionen.push({ nr: e.versionen.length + 1, zeit: T.jetzt, wer: name(T.db, T.wer), dateiId: text(d.dateiId, 40), dateiPfad: text(d.dateiPfad, 300),
      inhalt: inhalt, groesse: +d.groesse || 0, typ: text(d.typ, 100), notiz: text(d.notiz, 300) });
    return { nr: e.versionen.length, neueVersion: e.versionen.length > 1 };
  };
  AKTIONEN['material.version'] = AKTIONEN['material.datei']; // ältere Aufrufe
  function dateiIds(eintraege) { var ids = []; eintraege.forEach(function (e) { (e.versionen || []).forEach(function (v) { if (v.dateiId) ids.push(v.dateiId); }); }); return ids; }
  AKTIONEN['material.dateiLoeschen'] = function (T, d) {
    nurKoord(T);
    var m = finde(T.db.material, d.id); if (!m) throw Fehler('Material nicht gefunden.', 404);
    var weg = m.dateien.filter(function (x) { return x.id === d.dateiId; });
    if (!weg.length) throw Fehler('Datei nicht gefunden.', 404);
    m.dateien = m.dateien.filter(function (x) { return x.id !== d.dateiId; });
    return { entfernt: dateiIds(weg) };
  };
  AKTIONEN['material.loeschen'] = function (T, d) {
    nurKoord(T);
    var m = finde(T.db.material, d.id);
    T.db.material = T.db.material.filter(function (x) { return x.id !== d.id; });
    return { ok: true, entfernt: m ? dateiIds(m.dateien) : [] };
  };

  /* Nachrichten an alle, Mitteilungen, WhatsApp-Entwürfe */
  AKTIONEN['nachricht.anAlle'] = function (T, d) {
    nurKoord(T);
    var inhalt = text(d.text, 2000); if (!inhalt) throw Fehler('Bitte eine Nachricht schreiben.');
    var n = { id: neueId('n'), zeit: T.jetzt, von: T.wer, text: inhalt };
    T.db.nachrichten.push(n);
    aktive(T.db).forEach(function (p) { if (p.id !== T.wer) melde(T, p.id, 'Nachricht von ' + person(T.db, T.wer).name, inhalt, null, 'nachricht'); });
    if (d.whatsapp) whatsapp(T, null, 'nachricht', inhalt);
    return { id: n.id };
  };
  AKTIONEN['mitteilung.gelesen'] = function (T, d) {
    T.db.mitteilungen.forEach(function (m) { if (m.an === T.wer && (!d.id || m.id === d.id)) m.gelesen = true; });
    return { ok: true };
  };
  AKTIONEN['whatsapp.erledigt'] = function (T, d) {
    nurKoord(T);
    var w = finde(T.db.whatsapp, d.id); if (!w) throw Fehler('Nachricht nicht gefunden.', 404);
    w.erledigt = true; w.erledigtVon = T.wer;
    return { ok: true };
  };
  AKTIONEN['einstellungen.speichern'] = function (T, d) {
    nurAdmin(T);
    var e = T.db.einstellungen;
    function zahl(x, min, max, alt) { x = parseInt(x, 10); return x >= min && x <= max ? x : alt; }
    e.vorrechtStunden = zahl(d.vorrechtStunden, 0, 336, e.vorrechtStunden);
    e.nachfassTage = zahl(d.nachfassTage, 1, 30, e.nachfassTage);
    e.warnTage = zahl(d.warnTage, 1, 30, e.warnTage);
    e.erinnerungTage = zahl(d.erinnerungTage, 1, 14, e.erinnerungTage);
    if (istZeit(d.vortagUhrzeit)) e.vortagUhrzeit = d.vortagUhrzeit;
    e.koordTel = text(d.koordTel, 40);
    protokoll(T, 'Einstellungen geändert');
    return { ok: true };
  };

  // Ersteinrichtung und Passwort-Rücksetzen per Kommandozeile: legt den Admin an oder macht eine Person zum Admin
  function adminAnlegen(db, name, email, jetzt) {
    db = kopie(db);
    email = text(email, 120).toLowerCase();
    // Neue Installation: gleich mit den InnoSchool-Workshops starten
    if (!db.workshops.length && !db.personen.length) WORKSHOP_VORLAGEN.forEach(function (v) { db.workshops.push(vorlageAlsWorkshop(v)); });
    var p = null;
    db.personen.forEach(function (x) { if ((x.email || '').toLowerCase() === email) p = x; });
    if (!p) {
      p = { id: neueId('p'), name: text(name, 80) || email.split('@')[0], email: email, tel: '', rolle: 'admin', vorrecht: false, aktiv: true, token: zufall(24), erstellt: jetzt };
      db.personen.push(p);
    } else { p.rolle = 'admin'; p.aktiv = true; if (name) p.name = text(name, 80); }
    db.protokoll.push({ zeit: jetzt, wer: 'Installation', text: 'Admin-Zugang eingerichtet für ' + p.name, terminId: null });
    return { db: db, person: p };
  }

  /* ---------- Ausführen ---------- */
  function ausfuehren(db, aktion, daten, ctx) {
    var fn = Object.prototype.hasOwnProperty.call(AKTIONEN, aktion) ? AKTIONEN[aktion] : null;
    if (typeof fn !== 'function') throw Fehler('Unbekannte Aktion.', 404);
    var ich = person(db, ctx.wer);
    if (!ich || ich.aktiv === false) throw Fehler('Nicht angemeldet.', 401);
    var T = { db: normalisieren(kopie(db)), wer: ctx.wer, jetzt: ctx.jetzt, neu: [] };
    var ergebnis = fn(T, daten && typeof daten === 'object' ? daten : {});
    zeitlaufIntern(T);
    return { db: T.db, ergebnis: ergebnis, neu: T.neu };
  }

  /* ---------- Automatik ---------- */
  function namen(db, t) { return t.teilnehmer.map(function (x) { return name(db, x.personId); }).join(', '); }
  function details(db, t) {
    var f = t.fahrerId && person(db, t.fahrerId), l = t.leadId && person(db, t.leadId);
    return workshopName(db, t) + ', ' + datumLang(t.datum) + ', ' + t.beginn + '–' + t.ende + '\n' + schuleName(db, t) +
      (t.kontaktName ? '\nAnsprechperson: ' + t.kontaktName + (t.kontaktTel ? ', ' + t.kontaktTel : '') : '') +
      '\nTeam: ' + namen(db, t) + (l ? ' (Lead: ' + l.name + ')' : '') + '\nAuto: ' + AUTOS[t.auto] + (t.auto !== 'kein' ? ' – Fahrer: ' + (f ? f.name : 'noch offen') + (t.autoVon ? ', reserviert ' + t.autoVon + '–' + (t.autoBis || '') : '') : '') +
      (t.treffpunkt ? '\nTreffpunkt: ' + t.treffpunkt : '') + (t.packliste ? '\nPackliste: ' + t.packliste : '');
  }
  function zeitlaufIntern(T) {
    var db = T.db, e = db.einstellungen, jetzt = T.jetzt, alt = T.wer;
    T.wer = null;
    db.termine.forEach(function (t) {
      if (t.status === 'abgesagt' || startMs(t) < jetzt) return;
      t.erinnert = t.erinnert || {};
      var start = startMs(t), b = besetzung(t), ph = phase(t, jetzt);
      if (ph === 'offen' && !t.geoeffnetGemeldet) { protokoll(T, 'Vorrecht abgelaufen – für alle offen', t.id); oeffnen(T, t); }
      if (b.frei > 0 && ph === 'offen' && !t.nachgefasst && start - jetzt <= e.nachfassTage * TAG && t.geoeffnetGemeldet && jetzt - (t.erstellt || 0) > TAG) {
        t.nachgefasst = true;
        protokoll(T, 'Nachgefasst: noch nicht besetzt', t.id);
        aktive(db).forEach(function (p) {
          if (!dabei(t, p.id) && !ueberschneidung(db, t, p.id) && !abwesend(db, p.id, t.datum)) melde(T, p.id, 'Wir suchen noch jemanden', terminKurz(db, t), t.id, 'nachfassen');
        });
        whatsapp(T, t.id, 'nachfassen', 'Noch offen\n\n' + terminKurz(db, t) + '\n\nWer kann? ' + terminLink(db, t));
      }
      if (b.frei > 0 && !t.gewarnt && start - jetzt <= e.warnTage * TAG) {
        t.gewarnt = true;
        meldeKoord(T, 'Noch nicht besetzt', terminTitel(db, t) + ', ' + datumKurz(t.datum) + ': ' + b.anzahl + ' von ' + b.bedarf + ' Personen', t.id, 'warnung');
      }
      if (!t.erinnert.vorher && start - jetzt <= e.erinnerungTage * TAG) {
        t.erinnert.vorher = true;
        t.teilnehmer.forEach(function (x) { melde(T, x.personId, 'Erinnerung: Einsatz in ' + e.erinnerungTage + ' Tagen', details(db, t), t.id, 'erinnerung'); });
        if (t.auto !== 'kein' && !t.fahrerId && t.teilnehmer.length) meldeKoord(T, 'Fahrer fehlt', terminTitel(db, t) + ', ' + datumKurz(t.datum), t.id, 'warnung');
      }
      var vortag = lokalMs(datumVon(lokalMs(t.datum, '12:00') - TAG), e.vortagUhrzeit);
      if (!t.erinnert.vortag && jetzt >= vortag) {
        t.erinnert.vortag = true;
        t.teilnehmer.forEach(function (x) { melde(T, x.personId, 'Morgen: ' + workshopName(db, t), details(db, t), t.id, 'erinnerung'); });
      }
    });
    honorarErinnern(T);
    // Aufbewahrung: Mitteilungen 90 Tage, Protokoll 400 Tage
    db.mitteilungen = db.mitteilungen.filter(function (m) { return m.zeit > jetzt - 90 * TAG; });
    db.protokoll = db.protokoll.filter(function (m) { return m.zeit > jetzt - 400 * TAG; });
    db.whatsapp = db.whatsapp.filter(function (w) { return !w.erledigt || w.zeit > jetzt - 30 * TAG; });
    T.wer = alt;
  }
  function zeitlauf(db, jetzt) {
    var T = { db: normalisieren(kopie(db)), wer: null, jetzt: jetzt, neu: [] };
    zeitlaufIntern(T);
    return { db: T.db, neu: T.neu };
  }

  /* ---------- Honorarnote (Abrechnung für fallweise Beschäftigte) ---------- */
  var BUNDESLAENDER = ['Steiermark', 'Burgenland', 'Kärnten', 'Niederösterreich', 'Oberösterreich', 'Salzburg', 'Tirol', 'Vorarlberg', 'Wien', 'Ausland'];
  // Bundesland aus der Postleitzahl einer Adresse (nur Vorschlag)
  function bundeslandAusPlz(adresse) {
    var m = String(adresse || '').match(/(?:^|\D)(\d{4})(?:\D|$)/); if (!m) return '';
    var p = +m[1];
    if (p < 1000) return '';
    if (p < 2000) return 'Wien';
    if (p < 4000) return 'Niederösterreich';
    if (p < 5000) return 'Oberösterreich';
    if (p < 6000) return 'Salzburg';
    if (p < 6700) return 'Tirol';
    if (p < 7000) return 'Vorarlberg';
    if (p < 8000) return 'Burgenland';
    if (p < 9000) return p >= 8380 && p <= 8385 ? 'Burgenland' : 'Steiermark';
    return p >= 9900 ? 'Tirol' : 'Kärnten';
  }
  function heimatLand(db) { return db.einstellungen.honorarHeimat || 'Steiermark'; }
  function terminBundesland(db, t) {
    var s = t.schuleId && finde(db.schulen, t.schuleId);
    return t.bundesland || (s && s.bundesland) || bundeslandAusPlz(t.adresse) || bundeslandAusPlz(s && s.adresse) || heimatLand(db);
  }
  function minuten(z) { return istZeit(z) ? +z.slice(0, 2) * 60 + +z.slice(3, 5) : null; }
  function zeitKurz(z) { return istZeit(z) ? String(+z.slice(0, 2)) + ':' + z.slice(3, 5) : ''; }
  function rund2(x) { return Math.round(x * 100) / 100; }
  // Vorschlag für die abgerechnete Zeit: inkl. Fahrt (Auto-Reservierung) bzw. Aufbau
  function honorarStandardZeit(t) {
    var von = zeitVon(startMs(t) - (t.aufbau || 0) * 60000), bis = t.ende;
    if (t.auto !== 'kein' && istZeit(t.autoVon) && minuten(t.autoVon) < minuten(von)) von = t.autoVon;
    if (t.auto !== 'kein' && istZeit(t.autoBis) && minuten(t.autoBis) > minuten(bis)) bis = t.autoBis;
    return { von: von, bis: bis };
  }
  function honorarZeilen(db, pid, monat, jetzt) {
    var out = [];
    db.termine.forEach(function (t) {
      if (t.status === 'abgesagt' || t.datum.slice(0, 7) !== monat) return;
      var x = null; t.teilnehmer.forEach(function (y) { if (y.personId === pid) x = y; });
      if (!x) return;
      var std = honorarStandardZeit(t);
      out.push({ art: 'termin', id: t.id, datum: t.datum, leistung: x.hText || schuleName(db, t), von: x.hVon || std.von, bis: x.hBis || std.bis,
        geaendert: !!(x.hVon || x.hBis || x.hText), standard: std, bundesland: terminBundesland(db, t), geplant: jetzt !== undefined && endeMs(t) > jetzt });
    });
    (db.honorarExtra || []).forEach(function (e) {
      if (e.personId !== pid || e.datum.slice(0, 7) !== monat) return;
      out.push({ art: 'extra', id: e.id, datum: e.datum, leistung: e.leistung, von: e.von, bis: e.bis, bundesland: e.bundesland || heimatLand(db), geplant: jetzt !== undefined && lokalMs(e.datum, e.bis) > jetzt });
    });
    out.forEach(function (z) { var d = minuten(z.bis) - minuten(z.von); if (d < 0) d += 1440; z.stunden = rund2(d / 60); });
    return out.sort(function (a, b) { return (a.datum + a.von).localeCompare(b.datum + b.von); });
  }
  function honorarnoten(db, pid, monat, jetzt) {
    var p = person(db, pid), e = db.einstellungen; if (!p) return [];
    var heimat = heimatLand(db), zeilen = honorarZeilen(db, pid, monat, jetzt), satz = +p.honorarSatz > 0 ? +p.honorarSatz : +e.honorarSatz || 0;
    var mText = MONAT[+monat.slice(5, 7) - 1] + ' ' + monat.slice(0, 4);
    return ['heimat', 'marketing'].map(function (g) {
      var zs = zeilen.filter(function (z) { return (z.bundesland === heimat) === (g === 'heimat'); });
      if (!zs.length) return null;
      var laender = []; zs.forEach(function (z) { if (laender.indexOf(z.bundesland) < 0) laender.push(z.bundesland); });
      var n = null; (db.honorarNoten || []).forEach(function (x) { if (x.personId === pid && x.monat === monat && x.gruppe === g) n = x; });
      var stunden = rund2(zs.reduce(function (a, z) { return a + z.stunden; }, 0)), summe = rund2(stunden * satz), km = n ? +n.km || 0 : 0, naechtigung = n ? +n.naechtigung || 0 : 0;
      return { gruppe: g, personId: pid, name: p.name, monat: monat, monatText: mText, zeilen: zs, laender: laender,
        titel: g === 'heimat' ? heimat : 'Marketing · ' + laender.join(', '),
        kostenstelle: g === 'heimat' ? e.honorarKostenstelle : e.honorarKostenstelleMarketing,
        anmerkung: 'Workshops und Veranstaltungen ' + mText + ' - ' + laender.join(', '),
        stelle: e.honorarStelle, ort: e.honorarOrt, stunden: stunden, satz: satz, summe: summe, km: km, naechtigung: naechtigung, gesamt: rund2(summe + km + naechtigung),
        geplant: zs.filter(function (z) { return z.geplant; }).length };
    }).filter(Boolean);
  }
  function honorarPerson(T, pid) {
    pid = pid || T.wer;
    if (pid !== T.wer) nurKoord(T);
    if (!person(T.db, pid)) throw Fehler('Person nicht gefunden.', 404);
    return pid;
  }
  function betrag(x) { x = parseFloat(String(x === undefined || x === null ? '' : x).replace(',', '.')); return x > 0 && x < 100000 ? rund2(x) : 0; }
  AKTIONEN['honorar.zeile'] = function (T, d) {
    var pid = honorarPerson(T, d.personId), t = finde(T.db.termine, d.terminId);
    if (!t) throw Fehler('Termin nicht gefunden.', 404);
    var x = null; t.teilnehmer.forEach(function (y) { if (y.personId === pid) x = y; });
    if (!x) throw Fehler('Bei diesem Termin nicht eingetragen.');
    if (d.zuruecksetzen) { delete x.hVon; delete x.hBis; delete x.hText; return { ok: true }; }
    ['von', 'bis'].forEach(function (k) {
      if (d[k] === undefined) return;
      var key = k === 'von' ? 'hVon' : 'hBis';
      if (!d[k]) delete x[key]; else if (istZeit(d[k])) x[key] = d[k]; else throw Fehler('Bitte eine Uhrzeit wie 07:30 eingeben.');
    });
    if (d.leistung !== undefined) { var l = text(d.leistung, 80); if (l && l !== schuleName(T.db, t)) x.hText = l; else delete x.hText; }
    return { ok: true };
  };
  AKTIONEN['honorar.extra'] = function (T, d) {
    var pid = honorarPerson(T, d.personId);
    var e = d.id ? finde(T.db.honorarExtra, d.id) : { id: neueId('h'), personId: pid };
    if (!e) throw Fehler('Eintrag nicht gefunden.', 404);
    if (e.personId !== T.wer) nurKoord(T);
    if (!istDatum(d.datum)) throw Fehler('Bitte ein Datum wählen.');
    if (!istZeit(d.von) || !istZeit(d.bis)) throw Fehler('Bitte von und bis als Uhrzeit eingeben.');
    e.datum = d.datum; e.von = d.von; e.bis = d.bis;
    e.leistung = text(d.leistung, 80); if (!e.leistung) throw Fehler('Bitte eintragen, was du gemacht hast (z. B. Innoday).');
    e.bundesland = BUNDESLAENDER.indexOf(d.bundesland) >= 0 ? d.bundesland : heimatLand(T.db);
    if (!d.id) T.db.honorarExtra.push(e);
    return { id: e.id };
  };
  AKTIONEN['honorar.extraLoeschen'] = function (T, d) {
    var e = finde(T.db.honorarExtra, d.id); if (!e) throw Fehler('Eintrag nicht gefunden.', 404);
    if (e.personId !== T.wer) nurKoord(T);
    T.db.honorarExtra = T.db.honorarExtra.filter(function (x) { return x.id !== e.id; });
    return { ok: true };
  };
  AKTIONEN['honorar.note'] = function (T, d) {
    var pid = honorarPerson(T, d.personId);
    if (!/^\d{4}-\d{2}$/.test(d.monat || '') || (d.gruppe !== 'heimat' && d.gruppe !== 'marketing')) throw Fehler('Ungültige Angabe.');
    var n = null; T.db.honorarNoten.forEach(function (x) { if (x.personId === pid && x.monat === d.monat && x.gruppe === d.gruppe) n = x; });
    if (!n) { n = { personId: pid, monat: d.monat, gruppe: d.gruppe }; T.db.honorarNoten.push(n); }
    if (d.km !== undefined) n.km = betrag(d.km);
    if (d.naechtigung !== undefined) n.naechtigung = betrag(d.naechtigung);
    return { ok: true };
  };
  AKTIONEN['honorar.einstellungen'] = function (T, d) {
    nurKoord(T);
    var e = T.db.einstellungen;
    if (d.satz !== undefined) { var s = betrag(d.satz); if (!s) throw Fehler('Bitte einen Stundensatz eingeben.'); e.honorarSatz = s; }
    if (d.kostenstelle !== undefined) e.honorarKostenstelle = text(d.kostenstelle, 20);
    if (d.kostenstelleMarketing !== undefined) e.honorarKostenstelleMarketing = text(d.kostenstelleMarketing, 20);
    if (d.stelle !== undefined) e.honorarStelle = text(d.stelle, 80);
    if (d.ort !== undefined) e.honorarOrt = text(d.ort, 40) || 'Graz';
    if (d.erinnerungTag !== undefined) { var tg = parseInt(d.erinnerungTag, 10); e.honorarErinnerungTag = tg >= 0 && tg <= 28 ? tg : e.honorarErinnerungTag; }
    protokoll(T, 'Einstellungen Honorarnote geändert');
    return { ok: true };
  };
  function honorarErinnern(T) {
    var db = T.db, tag = +db.einstellungen.honorarErinnerungTag;
    if (!tag) return;
    var heute = datumVon(T.jetzt), mo = heute.slice(0, 7);
    if (+heute.slice(8, 10) < tag || T.jetzt < lokalMs(heute, '09:00') || db.honorarErinnert[mo]) return;
    db.honorarErinnert[mo] = true;
    aktive(db).forEach(function (p) {
      var n = honorarnoten(db, p.id, mo, T.jetzt); if (!n.length) return;
      var std = rund2(n.reduce(function (a, x) { return a + x.stunden; }, 0)), anz = n.reduce(function (a, x) { return a + x.zeilen.length; }, 0);
      melde(T, p.id, 'Honorarnote ' + n[0].monatText + ' ist vorbereitet',
        anz + (anz === 1 ? ' Einsatz' : ' Einsätze') + ', ' + String(std).replace('.', ',') + ' Std.' + (n.length > 1 ? ' – zwei Noten (Steiermark und Marketing)' : '') + '. Bitte kurz prüfen, herunterladen und bis zum 28. abgeben.', null, 'honorar');
    });
  }

  /* ---------- Excel-Export: Zeilen im Format der bisherigen Tabelle ---------- */
  function monateZwischen(von, bis) {
    var out = [], y = +von.slice(0, 4), m = +von.slice(5, 7), ey = +bis.slice(0, 4), em = +bis.slice(5, 7);
    for (var i = 0; i < 60 && (y < ey || (y === ey && m <= em)); i++) { out.push(y + '-' + zwei(m)); m++; if (m > 12) { m = 1; y++; } }
    return out;
  }
  function exportDaten(db, von, bis, opt) {
    opt = opt || {};
    var monate = [];
    monateZwischen(von, bis).forEach(function (mo) {
      var ts = db.termine.filter(function (t) { return t.datum.slice(0, 7) === mo && (opt.abgesagte !== false || t.status !== 'abgesagt'); })
        .sort(function (a, b) { return startMs(a) - startMs(b); });
      var zeilen = ts.map(function (t) {
        var s = t.schuleId && finde(db.schulen, t.schuleId), f = t.fahrerId ? { id: t.fahrerId, name: name(db, t.fahrerId) } : null, l = t.leadId ? { id: t.leadId } : null;
        function rolle(p) { var r = []; if (l && l.id === p.id) r.push('Lead'); if (f && f.id === p.id) r.push('Autofahrer*in'); return p.name + (r.length ? ' (' + r.join(', ') + ')' : ''); }
        var ps = t.teilnehmer.map(function (x) { return { id: x.personId, name: name(db, x.personId) }; });
        var vorne = ps.filter(function (p) { return (l && l.id === p.id) || (f && f.id === p.id); });
        var rest = ps.filter(function (p) { return vorne.indexOf(p) < 0; });
        var personen = vorne.map(rolle).join('\n') + (vorne.length && rest.length ? '\n' : '') + rest.map(function (p) { return p.name; }).join(', ');
        var frei = besetzung(t).frei;
        if (frei && t.status !== 'abgesagt') personen += (personen ? '\n' : '') + (frei === 1 ? 'noch 1 Platz frei' : 'noch ' + frei + ' Plätze frei');
        var w = t.workshopId && finde(db.workshops, t.workshopId);
        return {
          datum: t.datum, abgesagt: t.status === 'abgesagt',
          uhrzeit: t.beginn + ' - ' + t.ende,
          schule: schuleName(db, t) + (t.klasse ? ' (' + t.klasse + ')' : ''),
          ort: t.ort || (s && s.ort) || '',
          auto: t.auto === 'kein' ? 'NEIN' : 'JA (' + AUTOS[t.auto] + ')',
          autoZeit: t.auto === 'kein' ? '-' : (t.autoVon ? t.autoVon + ' - ' + (t.autoBis || '') : 'offen'),
          fahrer: t.auto === 'kein' ? '-' : (f ? f.name : 'offen'),
          personen: personen || '-',
          thema: workshopName(db, t) + (t.thema ? ' – ' + t.thema : ''),
          schueler: t.schueler || '',
          packliste: t.packliste || (w && w.packliste) || ''
        };
      });
      monate.push({ monat: mo, titel: mo.slice(5, 7) + '/' + mo.slice(2, 4), zeilen: zeilen });
    });
    var initiativen = db.projekte.slice().sort(function (a, b) { return (a.status === 'aktiv' ? 0 : 1) - (b.status === 'aktiv' ? 0 : 1); }).map(function (p) {
      var offen = p.aufgaben.filter(function (a) { return !a.erledigt; });
      var ver = (p.verantwortlich || []).map(function (id) { var x = person(db, id); return x ? x.name : ''; }).filter(Boolean);
      if (!ver.length) offen.forEach(function (a) { var x = a.zustaendig && person(db, a.zustaendig); if (x && ver.indexOf(x.name) < 0) ver.push(x.name); });
      return {
        name: p.name, stand: p.stand || (p.status === 'abgeschlossen' ? 'Abgeschlossen' : 'laufend'), beschreibung: p.beschreibung || '',
        verantwortung: ver.join(', '),
        naechster: offen.slice(0, 3).map(function (a) { return a.titel + (a.faellig ? ' (bis ' + a.faellig.split('-').reverse().join('.') + ')' : ''); }).join('\n'),
        bezirk: p.bezirk || ''
      };
    });
    var ideen = (db.ideen || []).filter(function (i) { return i.status !== 'erledigt'; }).map(function (i) { return { titel: i.titel, ort: i.ort || '', auto: i.auto || '', zusatz: i.zusatz || '' }; });
    return { monate: monate, initiativen: initiativen, ideen: ideen };
  }

  // Sicht für eine Person: Teammitglieder sehen keine Telefonnummern/Links der anderen, keine Tokens
  function sichtFuer(db, pid) {
    var p = person(db, pid);
    if (!p) return null;
    var s = normalisieren(kopie(db));
    delete s.pushAbos;
    if (!istKoord(p)) {
      s.personen = s.personen.filter(function (x) { return x.aktiv !== false; }).map(function (x) {
        return { id: x.id, name: x.name, rolle: x.rolle, vorrecht: x.vorrecht, tel: x.id === pid ? x.tel : '', email: x.id === pid ? x.email : '', push: x.id === pid ? x.push : undefined, honorarSatz: x.id === pid ? x.honorarSatz : undefined };
      });
      s.mitteilungen = s.mitteilungen.filter(function (m) { return m.an === pid; });
      s.whatsapp = []; s.protokoll = []; s.ideen = [];
      s.abwesenheiten = (s.abwesenheiten || []).filter(function (a) { return a.personId === pid; });
      s.einstellungen = { koordTel: db.einstellungen.koordTel, appUrl: db.einstellungen.appUrl };
      Object.keys(db.einstellungen).forEach(function (k) { if (k.indexOf('honorar') === 0) s.einstellungen[k] = db.einstellungen[k]; });
      s.honorarExtra = s.honorarExtra.filter(function (x) { return x.personId === pid; });
      s.honorarNoten = s.honorarNoten.filter(function (x) { return x.personId === pid; });
    } else {
      s.mitteilungen = s.mitteilungen.filter(function (m) { return m.an === pid || istAdmin(p); });
      if (!istAdmin(p)) s.personen.forEach(function (x) { if (x.rolle === 'admin' && x.id !== pid) x.token = undefined; });
    }
    return s;
  }

  return {
    neueDb: neueDb, BUNDESLAENDER: BUNDESLAENDER, bundeslandAusPlz: bundeslandAusPlz, terminBundesland: terminBundesland, honorarStandardZeit: honorarStandardZeit, honorarZeilen: honorarZeilen, honorarnoten: honorarnoten, zeitKurz: zeitKurz, WORKSHOP_VORLAGEN: WORKSHOP_VORLAGEN, workshopAblaufAusText: workshopAblaufAusText, workshopAblaufAlsText: workshopAblaufAlsText, schwerpunkte: schwerpunkte, vorlageAlsWorkshop: vorlageAlsWorkshop, fehlendeVorlagen: fehlendeVorlagen, ablaufVorschlag: ablaufVorschlag, ablaufAnpassen: ablaufAnpassen, ablaufAusText: ablaufAusText, ablaufAlsText: ablaufAlsText, ablaufZeiten: ablaufZeiten, generischerAblauf: generischerAblauf, normalisieren: normalisieren, name: name, abwesend: abwesend, kommendeEinsaetze: kommendeEinsaetze, exportDaten: exportDaten, monateZwischen: monateZwischen, adminAnlegen: adminAnlegen, ausfuehren: ausfuehren, zeitlauf: zeitlauf, sichtFuer: sichtFuer, AKTIONEN: AKTIONEN,
    phase: phase, besetzung: besetzung, darfZusagen: darfZusagen, dabei: dabei, ueberschneidung: ueberschneidung,
    person: person, istKoord: istKoord, istAdmin: istAdmin, schuleName: schuleName, workshopName: workshopName,
    terminTitel: terminTitel, terminKurz: terminKurz, details: details, namen: namen, startMs: startMs, endeMs: endeMs,
    lokalMs: lokalMs, datumVon: datumVon, zeitVon: zeitVon, datumLang: datumLang, datumKurz: datumKurz, wannText: wannText,
    istDatum: istDatum, istZeit: istZeit, AUTOS: AUTOS, MONAT: MONAT, WTAG: WTAG, TAG: TAG, STUNDE: STUNDE,
    zufall: zufall, setzeZufall: setzeZufall, neueId: neueId, finde: finde, terminLink: terminLink, standardEinstellungen: standardEinstellungen
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = IS;
